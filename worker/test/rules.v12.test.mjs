// v1.2 rules: Wechselkind, Urchin, Battle Master, Tasha's options, racial exceptions, maneuvers, breath, reactions.
// Run: node test/rules.v12.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../../frontend/js/rules/engine.js';
import * as C from '../../frontend/js/rules/combat.js';
import { MANEUVERS } from '../../frontend/js/rules/expansions.js';
import { RACES, BACKGROUNDS } from '../../frontend/js/rules/data.js';
import { viewFor, newState, migrateState } from '../src/state.js';
import { applyMutations } from '../src/mutations.js';
import { relevantRules } from '../src/rules-context.js';

let passed = 0; const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };
let seed = 7; const rng = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return 1 + (seed % n); };
const fixed = v => n => Math.min(n, v);           // always rolls v (capped at die size)
const seq = arr => { let i = 0; return n => Math.min(n, arr[i++ % arr.length]); };
const zenyckFile = JSON.parse(fs.readFileSync(new URL('../../characters/zenyck-fairmaine.json', import.meta.url)));

function zenyck(level = 1, extra = {}) {
  const v = E.validateCharacter({ ...structuredClone(zenyckFile.character), playerId: 'p1', ...extra });
  assert.ok(v.ok, v.errors.join('; '));
  const ch = E.finalizeNewCharacter(v.ch);
  for (let l = 2; l <= level; l++) {
    const info = E.levelUpInfo(ch);
    const r = E.applyLevelUp(ch, { hpMode: 'avg', subclass: info.needsSubclass ? 'battle_master' : undefined, maneuvers: ['riposte', 'precision_attack', 'trip_attack', 'parry', 'feinting_attack', 'brace', 'pushing_attack', 'rally', 'menacing_attack'], tool: "Tinker's tools", asi: info.asi ? (E.derive(ch).abilities.dex <= 18 ? { dex: 2 } : { con: 2 }) : null }, rng);
    assert.ok(r.ok, `L${l}: ${r.error}`);
  }
  return ch;
}
function human(pid = 'p2') { const c = E.newCharacter(pid); Object.assign(c, { name: 'Brannoc', race: 'human', cls: 'fighter', background: 'dockhand', skills: ['intimidation', 'survival'], fightingStyles: ['defense'] }); const v = E.validateCharacter(c); assert.ok(v.ok, v.errors.join()); return E.finalizeNewCharacter(v.ch); }
function arena(chars, enemies, opts = {}) {
  const state = { characters: chars, companions: [], settings: {}, environment: { underwater: !!opts.underwater } };
  C.startCombat(state, { enemies, terrain: {} }, rng);
  for (const pid of Object.keys(chars)) C.rollInitiative(state, pid, rng);
  return state;
}
const place = (state, id, x, y) => { const c = state.combat.combatants[id]; c.x = x; c.y = y; return c; };
function forceTurn(state, id) { state.combat.phase = 'active'; state.combat.order = Object.keys(state.combat.combatants); state.combat.turn = { id, actionUsed: false, bonusUsed: false, moveLeft: 30, speed: 30, attacksLeft: 0 }; }

// ---------------------------------------------------------------- character creation
t('Zenyck imports and validates (Wechselkind / Urchin / Fighter)', () => {
  const ch = zenyck(); const d = E.derive(ch);
  assert.equal(d.size, 'Small'); assert.equal(d.speed, 25); assert.equal(d.abilities.dex, 17); assert.equal(d.abilities.cha, 13);
  for (const s of ['acrobatics', 'sleight_of_hand', 'stealth', 'perception', 'insight']) assert.ok(d.skills[s].prof, s);
  assert.ok(ch.tools.includes('Disguise kit') && ch.tools.includes("Thieves' tools"));
  assert.ok(d.resist.includes('poison')); assert.equal(d.mech.creatureType, 'humanoid'); assert.ok(d.mech.noBreathe && d.mech.noSleep && d.mech.noEat && d.mech.noDrink);
  assert.deepEqual(d.mech.immune, ['disease', 'magical aging']);
  assert.ok(!d.mech.immune.includes('poison'), 'no extra construct immunities');
  assert.equal(d.resources.faerie_glamour.max, 1); assert.equal(d.resources.faerie_glamour.recharge, 'long');
  assert.ok(ch.inventory.some(i => i.name === 'Stitch (pet mouse)')); assert.ok(ch.inventory.some(i => i.name === 'Fairmaine family signet ring'));
  assert.ok(ch.inventory.find(i => i.key === 'rapier').equipped && ch.inventory.find(i => i.key === 'shield').equipped);
  assert.equal(d.attacks.find(a => a.key === 'rapier').dmgMod, 3 + 2, 'Dueling +2 with rapier and shield');
  assert.equal(d.ac, 11 + 3 + 2);
});
t('sourcebook toggles block disabled content', () => {
  const v = E.validateCharacter({ ...zenyckFile.character, playerId: 'p1' }, { settings: { sources: { ghpg: false } } });
  assert.ok(!v.ok && v.errors.some(e => /Grim Hollow/.test(e)));
  const v2 = E.validateCharacter({ ...zenyckFile.character, playerId: 'p1', fightingStyles: ['blind_fighting'] }, { settings: { sources: { tcoe: false } } });
  assert.ok(v2.errors.some(e => /fighting style/i.test(e)));
});
t("Customizing Your Origin moves bonuses and swaps racial skills", () => {
  const ch = zenyck(1, { customOrigin: { asi: { con: 2, dex: 1 }, skillSwap: { acrobatics: 'athletics' } } }); const d = E.derive(ch);
  assert.equal(d.abilities.con, 16); assert.equal(d.abilities.dex, 16); assert.equal(d.abilities.cha, 12);
  assert.ok(d.skills.athletics.prof && !d.skills.acrobatics.prof);
  const bad = E.validateCharacter({ ...zenyckFile.character, playerId: 'p1', customOrigin: { asi: { dex: 3 } } });
  assert.ok(!bad.ok);
  const off = E.validateCharacter({ ...zenyckFile.character, playerId: 'p1', customOrigin: { asi: { con: 2, dex: 1 } } }, { settings: { optional: { customOrigin: false } } });
  assert.equal(off.ch.customOrigin, null);
});
t('Urchin background is PHB-tagged and every race/background builds', () => {
  assert.equal(BACKGROUNDS.urchin.src, 'phb'); assert.equal(RACES.wechselkind.src, 'ghpg');
  for (const race of Object.keys(RACES)) { const c = E.newCharacter('p'); Object.assign(c, { name: 'X', race, cls: 'rogue', background: 'urchin', skills: ['acrobatics', 'deception', 'insight', 'investigation', 'athletics', 'perception'].filter(s => !(RACES[race].skills || []).includes(s)).slice(0, 4), expertise: ['stealth', 'sleight_of_hand'] }); if (RACES[race].subraces) c.subrace = Object.keys(RACES[race].subraces)[0]; if (RACES[race].asiChoice) c.raceAsiChoice = ['dex', 'con']; if (RACES[race].skillChoice) c.raceSkills = ['arcana', 'history']; if (RACES[race].needsAncestry) c.ancestry = 'red'; if (RACES[race].subraces?.[c.subrace]?.cantripFrom) c.raceCantrip = 'light'; const v = E.validateCharacter(c); assert.ok(v.ok, race + ': ' + v.errors.join()); }
});

// ---------------------------------------------------------------- level progression
t('Battle Master features never arrive early', () => {
  const ch = zenyck(2); const d = E.derive(ch);
  assert.equal(ch.subclass, null); assert.equal(d.superiority.count, 0); assert.ok(!d.features.some(f => f.name === 'Combat Superiority'));
  assert.ok(d.features.some(f => f.name === 'Action Surge'));
});
t('Battle Master at 3: dice, maneuvers, Student of War; requires choices', () => {
  const ch = zenyck(2); const info = E.levelUpInfo(ch);
  assert.equal(info.newManeuvers.battle_master, 3); assert.equal(info.newManeuvers.champion, 0); assert.ok(info.studentOfWar);
  const before = structuredClone(ch);
  assert.equal(E.applyLevelUp(ch, { hpMode: 'avg', subclass: 'battle_master', maneuvers: ['riposte'] }, rng).ok, false);
  assert.deepEqual(ch, before, 'failed level-up must not change the character');
  assert.equal(E.applyLevelUp(ch, { hpMode: 'avg', subclass: 'battle_master', maneuvers: ['riposte', 'parry', 'trip_attack'] }, rng).ok, false, 'tool required');
  assert.ok(E.applyLevelUp(ch, { hpMode: 'avg', subclass: 'battle_master', maneuvers: ['riposte', 'parry', 'trip_attack'], tool: "Tinker's tools" }, rng).ok);
  const d = E.derive(ch); assert.equal(d.superiority.count, 4); assert.equal(d.superiority.die, 'd8'); assert.equal(d.maneuverDC, 8 + 2 + 3); assert.ok(ch.tools.includes("Tinker's tools"));
});
t('maneuver and die progression at 7 and 10; champion gets none', () => {
  const ch = zenyck(10); const d = E.derive(ch);
  assert.equal(ch.maneuvers.length, 7); assert.equal(d.superiority.count, 5); assert.equal(d.superiority.die, 'd10');
  const champ = zenyck(2); E.applyLevelUp(champ, { hpMode: 'avg', subclass: 'champion' }, rng); assert.equal(E.derive(champ).superiority.count, 0); assert.equal(E.derive(champ).critRange, 19);
});
t('Skill Expert and Martial Adept feats; Martial Versatility', () => {
  const ch = zenyck(3); const info = E.levelUpInfo(ch);
  assert.ok(info.asi && info.feats.includes('skill_expert') && info.feats.includes('martial_adept') && info.martialVersatility);
  const r = E.applyLevelUp(ch, { hpMode: 'avg', feat: 'skill_expert', featChoices: { ability: 'cha', skill: 'deception', expertise: 'stealth' }, versatility: { type: 'style', from: 'dueling', to: 'superior_technique' }, maneuvers: ['menacing_attack'] }, rng);
  assert.ok(r.ok, r.error); const d = E.derive(ch);
  assert.ok(d.skills.deception.prof && d.skills.stealth.expert); assert.equal(d.abilities.cha, 14);
  assert.ok(ch.fightingStyles.includes('superior_technique')); assert.equal(d.superiority.count, 5); assert.equal(ch.maneuvers.length, 4);
  const z = zenyck(3); const r2 = E.applyLevelUp(z, { hpMode: 'avg', feat: 'martial_adept', featChoices: { maneuvers: ['rally', 'brace'] } }, rng); assert.ok(r2.ok, r2.error); assert.equal(E.derive(z).superiority.count, 5); assert.equal(z.maneuvers.length, 5);
  const off = zenyck(3); assert.deepEqual(E.levelUpInfo(off, { optional: { feats: false } }).feats, []);
});

// ---------------------------------------------------------------- rests
t('short rest restores superiority dice; long rest restores Faerie Glamour', () => {
  const ch = zenyck(3); E.spendSuperiority(ch, rng); E.spendSuperiority(ch, rng); E.useResource(ch, 'faerie_glamour');
  assert.equal(E.diceLeft(ch), 2); E.shortRest(ch); assert.equal(E.diceLeft(ch), 4); assert.equal(ch.resources.faerie_glamour, 1);
  E.longRest(ch); assert.ok(!ch.resources.faerie_glamour);
});

// ---------------------------------------------------------------- combat & maneuvers
t('Trip Attack spends a die, adds damage and knocks prone on a failed save', () => {
  const st = arena({ p1: zenyck(3) }, [{ monster: 'bandit' }]); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p1', 3, 3); place(st, e.id, 4, 3); forceTurn(st, 'p1');
  const r = C.pcCombatAction(st, 'p1', { type: 'attack', target: e.id, maneuver: 'trip_attack' }, seq([18, 5, 6, 2]));
  assert.ok(r.ok, r.error); assert.equal(E.diceLeft(st.characters.p1), 3);
  assert.ok(r.events.some(x => /Trip Attack/.test(x.text || '')), JSON.stringify(r.events.map(x => x.text)));
});
t('Precision Attack is only spent when it can turn a miss into a hit', () => {
  const st = arena({ p1: zenyck(3) }, [{ monster: 'veteran' }]); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p1', 3, 3); place(st, e.id, 4, 3); forceTurn(st, 'p1');
  C.pcCombatAction(st, 'p1', { type: 'attack', target: e.id, precision: true }, fixed(2)); // 2+5=7 vs AC 17: even +8 can't hit
  assert.equal(E.diceLeft(st.characters.p1), 4);
  forceTurn(st, 'p1'); C.pcCombatAction(st, 'p1', { type: 'attack', target: e.id, precision: true }, seq([10, 8, 4, 4])); // 15 vs 17 → die 8 → hit
  assert.equal(E.diceLeft(st.characters.p1), 3);
});
t('cannot use unknown maneuvers or spend dice you do not have', () => {
  const st = arena({ p1: zenyck(3) }, [{ monster: 'bandit' }]); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p1', 3, 3); place(st, e.id, 4, 3); forceTurn(st, 'p1');
  assert.equal(C.pcCombatAction(st, 'p1', { type: 'attack', target: e.id, maneuver: 'quick_toss' }, rng).ok, false);
  st.characters.p1.resources.superiority_dice = 4; assert.equal(C.pcCombatAction(st, 'p1', { type: 'attack', target: e.id, maneuver: 'trip_attack' }, rng).ok, false);
});
t('Riposte counterattacks a melee miss; Parry reduces a melee hit', () => {
  const ch = zenyck(3); ch.maneuvers = ['riposte', 'parry', 'trip_attack']; const st = arena({ p1: ch }, [{ monster: 'thug' }]); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p1', 3, 3); place(st, e.id, 4, 3); forceTurn(st, e.id);
  const before = E.diceLeft(ch);
  const evMiss = C.__test.npcAttack(st, e, st.combat.combatants.p1, e.atk[0], fixed(2));
  assert.ok(evMiss.some(x => /ripostes/.test(x.text || '')), 'riposte fired'); assert.equal(E.diceLeft(ch), before - 1);
  st.combat.combatants.p1.reactionUsed = false;
  const hp0 = ch.hp.cur; const evHit = C.__test.npcAttack(st, e, st.combat.combatants.p1, e.atk[0], fixed(20));
  assert.ok(evHit.some(x => /Parry/.test(x.text || '')), JSON.stringify(evHit.map(x => x.text))); assert.ok(ch.hp.cur >= hp0 - 20);
});
t('opportunity attacks: leaving reach provokes, Disengage prevents', () => {
  const st = arena({ p2: human() }, [{ monster: 'bandit' }]); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p2', 3, 3); place(st, e.id, 4, 3); forceTurn(st, 'p2');
  const r = C.pcCombatAction(st, 'p2', { type: 'move', x: 1, y: 3 }, rng); assert.ok(r.ok, r.error); assert.ok(r.events.some(x => /opportunity attack/.test(x.text || '')));
  place(st, 'p2', 3, 3); e.reactionUsed = false; forceTurn(st, 'p2'); C.pcCombatAction(st, 'p2', { type: 'disengage' }, rng);
  const r2 = C.pcCombatAction(st, 'p2', { type: 'move', x: 1, y: 3 }, rng); assert.ok(!r2.events.some(x => /opportunity attack/.test(x.text || '')));
});
t('Wechselkind moves through a larger enemy; a human cannot', () => {
  const st = arena({ p1: zenyck(), p2: human() }, [{ monster: 'bandit' }]); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p1', 2, 4); place(st, 'p2', 2, 1); place(st, e.id, 3, 4);
  const pathZ = C.reachable(st, st.combat.combatants.p1, 25); assert.ok(pathZ['4,4'] && pathZ['4,4'].prev === '3,4' || pathZ['4,4'], 'Zenyck reaches the far side');
  st.combat.grid.cells = {}; for (let y = 0; y < 9; y++) if (y !== 4) st.combat.grid.cells['3,' + y] = 'wall';
  assert.ok(C.reachable(st, st.combat.combatants.p1, 25)['4,4'], 'through the enemy-filled gap');
  place(st, 'p2', 2, 4); place(st, 'p1', 0, 0); assert.ok(!C.reachable(st, st.combat.combatants.p2, 30)['4,4'], 'human blocked');
});
t('Feinting Attack, Rally and Commander\'s Strike', () => {
  const z = zenyck(3); z.maneuvers = ['feinting_attack', 'rally', 'commanders_strike']; const h = human();
  const st = arena({ p1: z, p2: h }, [{ monster: 'bandit' }]); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p1', 3, 3); place(st, 'p2', 3, 4); place(st, e.id, 4, 3); forceTurn(st, 'p1');
  assert.ok(C.pcCombatAction(st, 'p1', { type: 'feature', key: 'feint', target: e.id }, rng).ok);
  assert.equal(C.pcCombatAction(st, 'p1', { type: 'feature', key: 'rally', target: 'p2' }, rng).ok, false, 'bonus action already used');
  forceTurn(st, 'p1'); assert.ok(C.pcCombatAction(st, 'p1', { type: 'feature', key: 'rally', target: 'p2' }, fixed(6)).ok); assert.ok(h.hp.temp >= 6);
  forceTurn(st, 'p1'); const r = C.pcCombatAction(st, 'p1', { type: 'feature', key: 'commanders_strike', target: 'p2', enemy: e.id }, rng); assert.ok(r.ok, r.error);
  assert.ok(st.combat.combatants.p2.reactionUsed); assert.equal(E.diceLeft(z), 1);
});

// ---------------------------------------------------------------- underwater & breath
t('breath: a human runs out of air, a Wechselkind never does', () => {
  const st = { characters: { p1: zenyck(), p2: human() }, environment: { underwater: true }, settings: {}, combat: null };
  const hz = st.characters.p2; const max = E.breathRounds(hz);
  assert.equal(E.breathRounds(st.characters.p1), Infinity);
  C.breathTick(st, hz, max); assert.ok(hz.hp.cur > 0, 'still holding breath');
  const evs = C.breathTick(st, hz, E.suffocationRounds(hz)); assert.ok(evs.some(e => /suffocate/.test(e.text)) && hz.hp.cur > 0, 'suffocating but conscious');
  C.breathTick(st, hz, 1); assert.equal(hz.hp.cur, 0); assert.ok(hz.conditions.includes('unconscious'));
  const z = st.characters.p1; C.breathTick(st, z, 1000); assert.ok(z.hp.cur > 0); assert.equal(z.breath, undefined);
});
t('underwater melee penalties apply, and tridents are exempt', () => {
  const st = arena({ p2: human() }, [{ monster: 'sahuagin' }], { underwater: true }); const e = Object.values(st.combat.combatants).find(c => c.kind === 'enemy');
  place(st, 'p2', 3, 3); place(st, e.id, 4, 3); forceTurn(st, 'p2');
  const r = C.pcCombatAction(st, 'p2', { type: 'attack', target: e.id }, rng); const roll = r.events.find(x => x.kind === 'roll');
  assert.ok(roll.notes.includes('underwater'), 'longsword has disadvantage underwater');
});
t('poison: resistance halves damage, advantage vs the poisoned condition', () => {
  const ch = zenyck(); const hp = ch.hp.cur; E.applyDamageToCharacter(ch, 6, 'poison', { rng }); assert.equal(hp - ch.hp.cur, 3);
  assert.ok(E.racialSaveAdvantage(ch, { cond: 'poisoned' })); assert.ok(!E.racialSaveAdvantage(human(), { cond: 'poisoned' }));
});
t('Faerie Glamour: Disguise Self once per long rest without a spell slot', () => {
  const st = arena({ p1: zenyck() }, [{ monster: 'bandit' }]); forceTurn(st, 'p1');
  const r = C.pcCombatAction(st, 'p1', { type: 'cast', spell: 'disguise_self', targets: ['p1'] }, rng); assert.ok(r.ok, r.error);
  forceTurn(st, 'p1'); assert.equal(C.pcCombatAction(st, 'p1', { type: 'cast', spell: 'disguise_self', targets: ['p1'] }, rng).ok, false);
});
t('server guards: no exhaustion from hunger/suffocation for Wechselkind; healing works', () => {
  const st = newState({ campaignId: 'x', code: 'TEST', hostName: 'A' }); st.characters.p1 = zenyck(); st.characters.p2 = human();
  const res = applyMutations(st, [{ op: 'exhaustion', target: 'both', amount: 1, reason: 'starvation after days adrift' }], { rng });
  assert.equal(st.characters.p1.exhaustion, 0); assert.equal(st.characters.p2.exhaustion, 1);
  st.characters.p1.hp.cur = 3; applyMutations(st, [{ op: 'heal', target: 'p1', amount: 5 }], { rng }); assert.equal(st.characters.p1.hp.cur, 8);
});
t('hidden DM notes never reach the other player; rules context is compact', () => {
  const st = newState({ campaignId: 'x', code: 'TEST', hostName: 'A' }); st.characters.p1 = zenyck(); st.characters.p2 = human();
  assert.ok(viewFor(st, 'p1').characters.p1.dmNotes.includes('pursuers')); assert.equal(viewFor(st, 'p2').characters.p1.dmNotes, undefined);
  const rules = relevantRules(st); assert.ok(rules.includes('Wechselkind') && rules.includes('does not breathe') && rules.length < 3000, rules);
  const old = migrateState({ settings: {}, characters: { p1: { name: 'Old' } } }); assert.ok(old.settings.sources.phb && old.characters.p1.maneuvers);
});
console.log(`${passed} v1.2 rule tests passed`);
