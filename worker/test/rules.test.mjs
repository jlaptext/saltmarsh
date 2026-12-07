// Run: node test/rules.test.mjs
import assert from 'node:assert/strict';
import * as E from '../../frontend/js/rules/engine.js';
import * as C from '../../frontend/js/rules/combat.js';
import { CLASSES, RACES } from '../../frontend/js/rules/data.js';
import { spellsForClass, SPELLS } from '../../frontend/js/rules/spells.js';

let seed = 12345; const rng = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return 1 + (seed % n); };
let passed = 0; const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, e); process.exitCode = 1; } };

function build(pid, cls, race, extra = {}) {
  const c = E.newCharacter(pid); Object.assign(c, { name: pid + '-' + cls, cls, race }, extra);
  const L = CLASSES[cls]; const r = RACES[race];
  if (r.subraces) c.subrace = Object.keys(r.subraces)[0];
  if (r.asiChoice) c.raceAsiChoice = ['dex', 'con'];
  if (r.skillChoice) c.raceSkills = ['arcana', 'history'];
  if (r.needsAncestry) c.ancestry = 'red';
  if (r.subraces?.[c.subrace]?.cantripFrom) c.raceCantrip = 'light';
  const pool = (L.skillList === 'any' ? ['acrobatics', 'arcana', 'history', 'medicine', 'nature'] : L.skillList).filter(s => !['athletics', 'perception', 'intimidation', 'insight', 'religion'].includes(s) || true);
  const bgFixed = ['athletics', 'perception'];
  c.background = 'dockhand';
  c.skills = pool.filter(s => !bgFixed.includes(s) && !(r.skills || []).includes(s) && !(c.raceSkills || []).includes(s)).slice(0, L.skillCount);
  if (cls === 'rogue') c.expertise = c.skills.slice(0, 2);
  if (L.fightingStyleLevel === 1) c.fightingStyles = ['defense'];
  if (L.caster) {
    const list = spellsForClass(cls); const sc = E.spellcasting({ ...c, level: 1 });
    c.spells = { cantrips: list.filter(k => SPELLS[k].l === 0).slice(0, sc.cantrips), known: [], prepared: [] };
    const lv1 = list.filter(k => SPELLS[k].l === 1);
    if (L.spellbook) { c.spells.known = lv1.slice(0, 6); c.spells.prepared = lv1.slice(0, 3); }
    else if (L.prepared) c.spells.prepared = lv1.slice(0, 2);
    else c.spells.known = lv1.slice(0, sc.known);
  }
  if (cls === 'warlock') c.invocations = [];
  const v = E.validateCharacter(c); if (!v.ok) throw new Error(cls + '/' + race + ': ' + v.errors.join('; '));
  return E.finalizeNewCharacter(v.ch);
}

t('dice parser', () => { assert.equal(E.parseDice('2d6+3').bonus, 3); assert.throws(() => E.parseDice('2d6+abc')); const r = E.rollExpr('3d6', rng); assert.ok(r.total >= 3 && r.total <= 18); assert.equal(E.rollExpr('1d8+2', () => 8, { crit: true }).total, 18); });
t('d20 adv/dis', () => { const a = E.rollD20(rng, { adv: true }); assert.equal(a.rolls.length, 2); assert.equal(a.kept, Math.max(...a.rolls)); const b = E.rollD20(() => 1, { lucky: true }); assert.equal(b.kept, 1); });
t('every class & race builds', () => { for (const cls of Object.keys(CLASSES)) for (const race of Object.keys(RACES)) { const ch = build('p1', cls, race); const d = E.derive(ch); assert.ok(d.hpMax > 0 && d.ac >= 10, cls + race); } });
t('derived stats fighter', () => { const ch = build('p1', 'fighter', 'human'); const d = E.derive(ch); assert.equal(d.pb, 2); assert.equal(d.ac, 16 + 2 + 1); assert.equal(d.hpMax, 10 + E.mod(d.abilities.con)); });
t('point buy validation', () => { const c = E.newCharacter('p'); c.name = 'x'; c.abilityMethod = 'pointbuy'; c.base = { str: 15, dex: 15, con: 15, int: 15, wis: 8, cha: 8 }; assert.ok(E.validateCharacter(c).errors.some(e => e.includes('Point buy'))); });
t('damage, death saves, healing', () => { const ch = build('p1', 'wizard', 'elf'); E.applyDamageToCharacter(ch, ch.hp.cur, 'slashing', { rng }); assert.equal(ch.hp.cur, 0); assert.ok(ch.conditions.includes('unconscious')); E.applyDamageToCharacter(ch, 1, 'slashing', { rng }); assert.equal(ch.deathSaves.f, 1); E.healCharacter(ch, 5); assert.equal(ch.hp.cur, 5); assert.ok(!ch.conditions.includes('unconscious')); });
t('massive damage kills', () => { const ch = build('p1', 'wizard', 'elf'); E.applyDamageToCharacter(ch, ch.hp.max * 2 + 1, 'fire', { rng }); assert.ok(ch.dead); });
t('half-orc relentless', () => { const ch = build('p1', 'barbarian', 'half_orc'); E.applyDamageToCharacter(ch, ch.hp.cur + 1, 'slashing', { rng }); assert.equal(ch.hp.cur, 1); });
t('resistance', () => { const ch = build('p1', 'fighter', 'tiefling'); const before = ch.hp.cur; E.applyDamageToCharacter(ch, 6, 'fire', { rng }); assert.equal(before - ch.hp.cur, 3); });
t('spell slots & rests', () => { const ch = build('p1', 'cleric', 'dwarf'); assert.ok(E.spendSlot(ch, 1)); assert.ok(E.spendSlot(ch, 1)); assert.equal(E.spendSlot(ch, 1), false); E.longRest(ch); assert.ok(E.spendSlot(ch, 1)); });
t('level up', () => { const ch = build('p1', 'rogue', 'halfling'); ch.xp = 300; ch.levelUpPending = 1; const info = E.levelUpInfo(ch); assert.equal(info.level, 2); const r = E.applyLevelUp(ch, { hpMode: 'avg' }, rng); assert.ok(r.ok, r.error); assert.equal(ch.level, 2); assert.equal(E.derive(ch).hpMax, 8 + 5 + 2 * E.derive(ch).mods.con); });
t('level up to 4 with ASI and subclass', () => { const ch = build('p1', 'fighter', 'human'); for (let l = 2; l <= 4; l++) { const info = E.levelUpInfo(ch); const r = E.applyLevelUp(ch, { hpMode: 'avg', subclass: info.needsSubclass ? 'champion' : undefined, asi: info.asi ? { str: 2 } : null }, rng); assert.ok(r.ok, r.error); } assert.equal(ch.subclass, 'champion'); assert.equal(E.derive(ch).critRange, 19); });
t('currency', () => { const p = { cp: 0, sp: 0, ep: 0, gp: 10, pp: 1 }; assert.ok(E.spendGp(p, 12.5)); assert.equal(E.totalWealthGp(p), 7.5); assert.equal(E.spendGp(p, 100), false); });

function fight(seedVal) {
  seed = seedVal;
  const state = { characters: { p1: build('p1', 'fighter', 'human'), p2: build('p2', 'wizard', 'high_elf' in RACES ? 'elf' : 'elf') }, companions: [], world: { scene: 'docks' } };
  C.startCombat(state, { enemies: [{ monster: 'bandit', count: 2 }, { monster: 'giant_crab' }] }, rng);
  C.rollInitiative(state, 'p1', rng);
  C.beginCombat(state, rng);
  let guard = 0; const log = [];
  while (state.combat && state.combat.phase === 'active' && guard++ < 400) {
    const pid = state.combat.turn.id; const me = state.combat.combatants[pid];
    const foes = Object.values(state.combat.combatants).filter(c => c.kind === 'enemy' && !c.dead);
    const tgt = foes.sort((a, b) => C.dist(me, a) - C.dist(me, b))[0];
    let res;
    if (pid === 'p2') res = C.pcCombatAction(state, pid, { type: 'cast', spell: 'fire_bolt', targets: [tgt.id] }, rng);
    else {
      if (C.dist(me, tgt) > 5) { const best = C.reachable(state, me, state.combat.turn.moveLeft); let pick = null, bd = 1e9; for (const k of Object.values(best)) { const dd = C.dist(k, tgt); if (dd < bd && !Object.values(state.combat.combatants).some(c => c !== me && !c.dead && c.x === k.x && c.y === k.y)) { bd = dd; pick = k; } } if (pick) { const r = C.pcCombatAction(state, pid, { type: 'move', x: pick.x, y: pick.y }, rng); log.push(...(r.events || [])); } }
      res = C.pcCombatAction(state, pid, { type: 'attack', target: tgt.id }, rng);
    }
    if (res?.events) log.push(...res.events);
    if (!state.combat || state.combat.phase !== 'active') break;
    if (state.combat.turn.id === pid) { const r = C.pcCombatAction(state, pid, { type: 'end_turn' }, rng); log.push(...(r.events || [])); }
  }
  return { state, log, guard };
}
t('full combat simulation x20', () => { let wins = 0; for (let s = 1; s <= 20; s++) { const { state, guard } = fight(s * 7919); assert.ok(guard < 400, 'combat did not terminate'); assert.equal(state.combat.phase, 'ended'); if (state.combat.result.victory) wins++; C.finishCombat(state); } console.log('  party victories:', wins, '/ 20'); });
t('spell variety in combat', () => {
  seed = 99; const state = { characters: { p1: build('p1', 'cleric', 'human'), p2: build('p2', 'sorcerer', 'tiefling') }, companions: [] };
  C.startCombat(state, { enemies: [{ monster: 'skeleton', count: 3 }] }, rng); C.beginCombat(state, rng);
  let tries = 0;
  while (state.combat.phase === 'active' && tries++ < 50) {
    const pid = state.combat.turn.id; const foes = Object.values(state.combat.combatants).filter(c => c.kind === 'enemy' && !c.dead);
    const sp = pid === 'p1' ? 'sacred_flame' : (E.slotsAvailable(state.characters.p2)[1] ? 'magic_missile' : 'fire_bolt');
    const ch = state.characters[pid]; if (!E.castableSpells(ch).cantrips.includes(sp) && !E.castableSpells(ch).leveled.includes(sp)) { C.pcCombatAction(state, pid, { type: 'end_turn' }, rng); continue; }
    const r = C.pcCombatAction(state, pid, { type: 'cast', spell: sp, targets: foes.map(f => f.id) }, rng); assert.ok(r.ok, r.error);
    if (state.combat.phase === 'active' && state.combat.turn.id === pid) C.pcCombatAction(state, pid, { type: 'end_turn' }, rng);
  }
});
t('illegal actions rejected', () => {
  seed = 5; const state = { characters: { p1: build('p1', 'fighter', 'human'), p2: build('p2', 'rogue', 'halfling') }, companions: [] };
  C.startCombat(state, { enemies: [{ monster: 'zombie' }] }, rng); C.beginCombat(state, rng);
  const other = state.combat.turn.id === 'p1' ? 'p2' : 'p1';
  if (state.combat.turn.id !== 'p1' && state.combat.turn.id !== 'p2') return;
  assert.equal(C.pcCombatAction(state, other, { type: 'dash' }, rng).ok, false);
  const me = state.combat.turn.id; assert.ok(C.pcCombatAction(state, me, { type: 'dodge' }, rng).ok); assert.equal(C.pcCombatAction(state, me, { type: 'dash' }, rng).ok, false);
  assert.equal(C.pcCombatAction(state, me, { type: 'move', x: 11, y: 8 }, rng).ok, false);
});
console.log(`${passed} rule tests passed`);
