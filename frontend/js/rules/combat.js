// Server-authoritative 5e combat engine with a square grid (5 ft squares, 5-ft diagonals).
import { MONSTERS } from './monsters.js';
import { SPELLS } from './spells.js';
import { CR_XP, RACES } from './data.js';
import { WEAPONS } from './items.js';
import {
  derive, mod, rollExpr, rollD20, averageExpr, applyDamageToCharacter, healCharacter, spendSlot, useResource, resourcesMax,
  sneakDice, martialArtsDie, paladinAura, uid, clamp, itemInfo, hasCond, spellcasting, castableSpells, slotsAvailable, fmtMod,
  superiority, spendSuperiority, knowsManeuver, diceLeft, maneuverDC, raceMech, sizeOf, racialSaveAdvantage, breathRounds, suffocationRounds, racialSpellResource, equipped, itemGrants,
} from './engine.js';
import { MANEUVERS, sizeRank } from './expansions.js';
import { optionOn } from './sources.js';

export const GRID_W = 12, GRID_H = 9;
const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 5;

// ------------------------------------------------------------ helpers
export function charOf(state, c) { return c.kind === 'pc' ? state.characters[c.ref] : null; }
export function isDown(state, c) { if (!c) return true; if (c.kind === 'pc') { const ch = charOf(state, c); return !ch || ch.dead || ch.hp.cur <= 0; } return c.dead || c.fled || c.hp <= 0; }
export function hpOf(state, c) { return c.kind === 'pc' ? charOf(state, c).hp.cur : c.hp; }
export function maxHpOf(state, c) { return c.kind === 'pc' ? charOf(state, c).hp.max : c.maxHp; }
export function sideOf(c) { return c.kind === 'enemy' ? 'enemy' : 'party'; }
export function condsOf(state, c) { return c.kind === 'pc' ? (charOf(state, c).conditions || []) : (c.conditions || []); }
function effectsOf(state, c) { return c.kind === 'pc' ? (charOf(state, c).effects ||= []) : (c.effects ||= []); }
function hasEff(state, c, k) { return effectsOf(state, c).some(e => e.key === k); }
function removeEff(state, c, pred) { const arr = effectsOf(state, c); const keep = arr.filter(e => !pred(e)); arr.length = 0; arr.push(...keep); }
function addCond(state, c, cond) { const arr = c.kind === 'pc' ? (charOf(state, c).conditions ||= []) : (c.conditions ||= []); if (!arr.includes(cond)) arr.push(cond); }
function removeCond(state, c, cond) { if (c.kind === 'pc') { const ch = charOf(state, c); ch.conditions = (ch.conditions || []).filter(x => x !== cond); } else c.conditions = (c.conditions || []).filter(x => x !== cond); }
function incapacitated(state, c) { return condsOf(state, c).some(x => ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'].includes(x)); }
export function acOf(state, c) {
  let ac = c.kind === 'pc' ? derive(charOf(state, c)).ac : c.ac + (hasEff(state, c, 'shield_of_faith') ? 2 : 0) + (hasEff(state, c, 'haste') ? 2 : 0) + (c.effects || []).reduce((a, e) => a + (e.acBonus || 0), 0);
  return ac;
}
function nameOf(state, c) { return c.kind === 'pc' ? charOf(state, c).name : c.name; }
function living(state) { return Object.values(state.combat.combatants).filter(c => !isDown(state, c)); }
function foesOf(state, c) { return Object.values(state.combat.combatants).filter(o => sideOf(o) !== sideOf(c) && !isDown(state, o) && !o.fled); }
function friendsOf(state, c) { return Object.values(state.combat.combatants).filter(o => sideOf(o) === sideOf(c) && o.id !== c.id && !isDown(state, o)); }
function saveBonusOf(state, c, abil) {
  if (c.kind === 'pc') {
    const ch = charOf(state, c); const d = derive(ch); let b = d.saves[abil].bonus;
    if (!(ch.cls === 'paladin' && ch.level >= 6)) { for (const f of friendsOf(state, c)) if (f.kind === 'pc' && dist(f, c) <= 10) b += paladinAura(charOf(state, f)); }
    return b;
  }
  return mod(c.a[['str', 'dex', 'con', 'int', 'wis', 'cha'].indexOf(abil)]) + (c.saves?.[abil] || 0);
}
export function sizeOfC(state, c) { return c.kind === 'pc' ? sizeOf(charOf(state, c)) : (c.size || 'Medium'); }
// d20 saving throw for any combatant, applying racial advantages (e.g. Wechselkind vs poisoned) and auto-fails.
function rollSave(state, c, abil, rng, ctx = {}) {
  let adv = false;
  if (c.kind === 'pc') { const ch = charOf(state, c); adv = racialSaveAdvantage(ch, ctx); if (abil === 'dex' && ch.cls === 'barbarian' && ch.level >= 2 && !condsOf(state, c).includes('blinded')) adv = true; }
  const a = rng(20), b = adv ? rng(20) : a; const kept = Math.max(a, b);
  return { total: kept + saveBonusOf(state, c, abil), kept, adv, fail: autoFailSave(state, c, abil) };
}
function autoFailSave(state, c, abil) { return ['str', 'dex'].includes(abil) && condsOf(state, c).some(x => ['paralyzed', 'stunned', 'unconscious', 'petrified'].includes(x)); }
const DMG_VERBS = { slashing: ['slashes', 'carves into', 'cuts'], piercing: ['pierces', 'skewers', 'punctures'], bludgeoning: ['batters', 'smashes', 'pounds'], fire: ['scorches', 'sears', 'engulfs'], cold: ['freezes', 'chills', 'rimes'], lightning: ['jolts', 'shocks', 'arcs through'], thunder: ['blasts', 'rattles', 'booms against'], radiant: ['sears with light', 'burns with holy fire', 'blazes against'], necrotic: ['withers', 'drains', 'rots'], poison: ['poisons', 'sickens', 'envenoms'], acid: ['dissolves', 'burns', 'eats into'], force: ['slams', 'strikes', 'hammers'], psychic: ['wracks', 'assaults the mind of', 'torments'] };
function verb(type, rng) { const v = DMG_VERBS[type] || ['hits']; return v[rng(v.length) - 1]; }

// ------------------------------------------------------------ grid
function genTerrain(scene, rng) {
  const cells = {}; const put = (x, y, t) => { if (x >= 0 && y >= 0 && x < GRID_W && y < GRID_H) cells[key(x, y)] = t; };
  const n = 3 + rng(4);
  const mid = () => ({ x: 3 + rng(GRID_W - 6) - 1, y: rng(GRID_H) - 1 });
  if (['docks', 'coast', 'beach'].includes(scene)) { for (let y = 0; y < GRID_H; y++) { put(GRID_W - 1, y, 'water'); if (rng(2) === 1) put(GRID_W - 2, y, 'water'); } }
  if (['marsh', 'swamp'].includes(scene)) for (let i = 0; i < 10; i++) { const p = mid(); put(p.x, p.y, 'difficult'); }
  if (['cave', 'dungeon', 'cellar'].includes(scene)) for (let i = 0; i < n; i++) { const p = mid(); put(p.x, p.y, 'wall'); }
  if (['ship', 'deck'].includes(scene)) { for (let x = 0; x < GRID_W; x++) { put(x, 0, 'wall'); put(x, GRID_H - 1, 'wall'); } for (let i = 0; i < 3; i++) { const p = mid(); put(p.x, p.y, 'cover'); } }
  if (['tavern', 'house', 'manor', 'town', 'street'].includes(scene) || !scene) for (let i = 0; i < n; i++) { const p = mid(); put(p.x, p.y, 'cover'); }
  if (scene === 'underwater') for (let i = 0; i < 6; i++) { const p = mid(); put(p.x, p.y, rng(2) === 1 ? 'cover' : 'difficult'); }
  return cells;
}
function occupied(state, x, y, exceptId) { return Object.values(state.combat.combatants).some(c => c.id !== exceptId && !c.fled && !(c.kind !== 'pc' && c.dead) && c.x === x && c.y === y); }
function cell(state, x, y) { return state.combat.grid.cells[key(x, y)]; }
function passable(state, x, y) { return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H && cell(state, x, y) !== 'wall'; }
function freeSpotNear(state, x, y, id) {
  for (let r = 0; r < 6; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) { const nx = x + dx, ny = y + dy; if (passable(state, nx, ny) && !occupied(state, nx, ny, id)) return { x: nx, y: ny }; }
  return { x, y };
}
// Dijkstra over grid; can pass through allies, not foes. Returns map of reachable cells with cost & path.
export function reachable(state, c, budget) {
  const start = key(c.x, c.y); const best = { [start]: { cost: 0, prev: null, x: c.x, y: c.y } }; const q = [[0, c.x, c.y]];
  const through = c.kind === 'pc' && raceMech(charOf(state, c)).moveThroughLarger; const mine = sizeRank(sizeOfC(state, c));
  const foes = new Set(foesOf(state, c).filter(f => !(through && sizeRank(sizeOfC(state, f)) > mine)).map(f => key(f.x, f.y)));
  const swim = c.kind === 'pc' ? itemGrants(charOf(state, c)).swim > 0 : !!c.speedObj?.swim;
  while (q.length) {
    q.sort((a, b) => a[0] - b[0]); const [cost, x, y] = q.shift();
    if (cost > (best[key(x, y)]?.cost ?? Infinity)) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; const k = key(nx, ny);
      if (!passable(state, nx, ny) || foes.has(k)) continue;
      const t = cell(state, nx, ny); const step = (t === 'difficult' || (t === 'water' && !swim)) ? 10 : 5;
      const nc = cost + step; if (nc > budget) continue;
      if (nc < (best[k]?.cost ?? Infinity)) { best[k] = { cost: nc, prev: key(x, y), x: nx, y: ny }; q.push([nc, nx, ny]); }
    }
  }
  return best;
}
function pathTo(best, x, y) { const out = []; let k = key(x, y); while (k && best[k]) { out.unshift(best[k]); k = best[k].prev; } return out; }
function lineCells(a, b) { const out = []; let x0 = a.x, y0 = a.y; const x1 = b.x, y1 = b.y; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0); const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy; while (!(x0 === x1 && y0 === y1)) { const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } if (!(x0 === x1 && y0 === y1)) out.push({ x: x0, y: y0 }); } return out; }
function coverBonus(state, att, tgt) {
  if (dist(att, tgt) <= 5) return 0; let b = 0;
  for (const p of lineCells(att, tgt)) { const t = cell(state, p.x, p.y); if (t === 'wall') b = Math.max(b, 5); else if (t === 'cover') b = Math.max(b, 2); else if (occupied(state, p.x, p.y)) b = Math.max(b, 2); }
  return b;
}

// ------------------------------------------------------------ combat lifecycle
export function makeEnemy(spec, idx, rng) {
  const base = MONSTERS[spec.monster] || null;
  const m = base ? JSON.parse(JSON.stringify(base)) : { name: spec.name || 'Foe', type: spec.type || 'humanoid', cr: spec.cr || '1/4', ac: spec.ac || 12, hp: String(spec.hp || '2d8'), speed: { walk: spec.speed || 30 }, a: spec.abilities || [12, 12, 12, 10, 10, 10], atk: spec.attacks || [{ n: 'Strike', b: 3, d: '1d6+1', t: 'slashing' }] };
  if (spec.ac) m.ac = clamp(+spec.ac, 5, 25);
  if (Array.isArray(spec.attacks) && spec.attacks.length) m.atk = spec.attacks.slice(0, 4).map(a => ({ n: String(a.n || a.name || 'Attack').slice(0, 30), b: clamp(+(a.b ?? a.bonus ?? 3), -2, 15), d: String(a.d || a.damage || '1d6'), t: String(a.t || a.type || 'slashing'), rng: a.rng || (a.range ? [a.range, a.range * 3] : undefined) })).filter(a => { try { rollExpr(a.d, () => 1); return true; } catch { return false; } });
  let hp;
  if (spec.hp && /^\d+$/.test(String(spec.hp))) hp = clamp(parseInt(spec.hp, 10), 1, 500); else { try { hp = Math.max(1, rollExpr(m.hp, rng).total); } catch { hp = averageExpr('2d8'); } }
  const name = (spec.name || m.name) + (spec.count > 1 ? ' ' + String.fromCharCode(65 + (idx % 26)) : '');
  return {
    id: 'e' + uid('').slice(-6), kind: 'enemy', ref: spec.monster || 'custom', name: name.slice(0, 40), hp, maxHp: hp, ac: m.ac, a: m.a, atk: m.atk, multi: m.multi, traits: m.traits || [],
    res: m.res || [], imm: m.imm || [], vuln: m.vuln || [], condImm: m.condImm || [], type: m.type, cr: m.cr, xp: CR_XP[m.cr] ?? 50, speed: m.speed.walk || m.speed.swim || m.speed.fly || 30, speedObj: m.speed,
    pp: m.pp || 10 + mod(m.a[4]), conditions: [], effects: [], dead: false, fled: false, reactionUsed: false, initBonus: mod(m.a[1]), portrait: spec.portrait || m.type,
    size: ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].includes(spec.size) ? spec.size : (m.size || 'Medium'),
  };
}

export function startCombat(state, { enemies = [], scene, surprise = false, terrain } = {}, rng) {
  const events = [];
  const combat = { id: uid('cb'), round: 0, turnIndex: -1, order: [], combatants: {}, turn: null, phase: 'initiative', grid: { w: GRID_W, h: GRID_H, cells: {} }, defeated: [], startedAt: Date.now(), scene: scene || state.world?.scene || 'town' };
  combat.grid.cells = terrain && typeof terrain === 'object' ? terrain : genTerrain(combat.scene, rng);
  state.combat = combat;
  const pcs = Object.keys(state.characters).filter(pid => state.characters[pid] && !state.characters[pid].dead);
  pcs.forEach((pid, i) => { const ch = state.characters[pid]; combat.combatants[pid] = { id: pid, kind: 'pc', ref: pid, name: ch.name, x: 1, y: 3 + i * 2, init: null, initBonus: derive(ch).initiative, reactionUsed: false }; });
  (state.companions || []).filter(c => c.active && c.hp > 0).forEach((comp, i) => {
    const e = makeEnemy({ monster: comp.monster, name: comp.name, hp: String(comp.hp), ac: comp.ac }, 0, rng);
    Object.assign(e, { id: comp.id, kind: 'ally', maxHp: comp.maxHp || e.maxHp, hp: comp.hp, x: 0, y: 2 + i * 2, companion: true });
    combat.combatants[e.id] = e;
  });
  let idx = 0; const list = [];
  for (const spec of enemies.slice(0, 12)) { const count = clamp(spec.count || 1, 1, 8); for (let i = 0; i < count; i++) list.push(makeEnemy({ ...spec, count }, i, rng)); }
  list.slice(0, 12).forEach((e, i) => { const col = GRID_W - 2 - Math.floor(i / GRID_H); e.x = col; e.y = (i * 3 + 1) % GRID_H; combat.combatants[e.id] = e; idx++; });
  for (const c of Object.values(combat.combatants)) { const p = freeSpotNear(state, c.x, c.y, c.id); c.x = p.x; c.y = p.y; }
  // Roll initiative for NPCs now; PCs tap to roll
  for (const c of Object.values(combat.combatants)) if (c.kind !== 'pc') { const r = rng(20); c.init = r + c.initBonus; c.initRoll = r; }
  combat.surprise = !!surprise;
  combat.pendingInit = pcs.slice();
  events.push({ kind: 'combat', text: `⚔️ Combat begins! ${list.map(e => e.name).join(', ')}. Roll initiative!`, big: true });
  return events;
}

export function rollInitiative(state, pid, rng, opts = {}) {
  const cb = state.combat; if (!cb || cb.phase !== 'initiative') return { ok: false, error: 'Not rolling initiative now.' };
  const c = cb.combatants[pid]; if (!c || c.init != null) return { ok: false, error: 'Already rolled.' };
  const ch = charOf(state, c);
  // Relentless (Battle Master 15): regain a superiority die if you have none when rolling initiative
  if (ch.cls === 'fighter' && ch.subclass === 'battle_master' && ch.level >= 15 && diceLeft(ch) === 0 && ch.resources.superiority_dice > 0) ch.resources.superiority_dice--;
  const adv = ch.cls === 'barbarian' && ch.level >= 7;
  const r = rollD20(rng, { adv, lucky: RACES[ch.race]?.lucky });
  let bonus = 0; const notes = [];
  if (opts.ambush && knowsManeuver(ch, 'ambush') && !incapacitated(state, c)) { const sd = spendSuperiority(ch, rng); if (sd) { bonus = sd.value; notes.push(`Ambush +${sd.value}`); } }
  c.init = r.kept + c.initBonus + bonus; c.initRoll = r.kept;
  cb.pendingInit = cb.pendingInit.filter(x => x !== pid);
  return { ok: true, events: [{ kind: 'roll', actor: pid, label: 'Initiative', d20: r.rolls, kept: r.kept, mod: c.initBonus + bonus, total: c.init, mode: r.mode, sides: 20, notes }] };
}

export function beginCombat(state, rng) {
  const cb = state.combat; if (!cb || cb.phase !== 'initiative') return [];
  for (const pid of cb.pendingInit) rollInitiative(state, pid, rng);
  for (const c of Object.values(cb.combatants)) if (c.kind === 'pc') { const ch = charOf(state, c); if (ch.cls === 'fighter' && ch.subclass === 'battle_master' && ch.level >= 15 && diceLeft(ch) === 0 && ch.resources.superiority_dice > 0) ch.resources.superiority_dice--; }
  cb.pendingInit = [];
  cb.order = Object.values(cb.combatants).sort((a, b) => (b.init - a.init) || (b.initBonus - a.initBonus) || (a.kind === 'pc' ? -1 : 1)).map(c => c.id);
  cb.phase = 'active'; cb.round = 1; cb.turnIndex = -1;
  const events = [{ kind: 'combat', text: 'Initiative order: ' + cb.order.map(id => `${nameOf(state, cb.combatants[id])} (${cb.combatants[id].init})`).join(' → ') }];
  events.push(...advanceTurn(state, rng));
  return events;
}

function startTurnFor(state, c, rng) {
  const cb = state.combat; const events = [];
  c.reactionUsed = false;
  // expire effects owned by this combatant's turn
  for (const t of Object.values(cb.combatants)) removeEff(state, t, e => {
    let expire = false;
    if (e.until === 'start' && e.owner === c.id) expire = true;
    else if (e.rounds != null && e.owner === c.id) { e.rounds--; expire = e.rounds <= 0; }
    if (expire && e.key === 'cond') removeCond(state, t, e.cond);
    if (expire && e.key === 'raging') events.push({ kind: 'combat', text: `${nameOf(state, t)}'s rage subsides.` });
    return expire;
  });
  removeEff(state, c, e => e.key === 'dodge' || e.key === 'reckless_open');
  let speed = c.kind === 'pc' ? derive(charOf(state, c)).speed : (c.speed || 30);
  if (condsOf(state, c).includes('grappled') || condsOf(state, c).includes('restrained')) speed = 0;
  cb.turn = { id: c.id, actionUsed: false, bonusUsed: false, moveLeft: speed, speed, attacksLeft: 0, attackedLight: false, attackedMonk: false, sneakUsed: false, colossusUsed: false, disengaged: false, bonusSpell: false, actionSpell: false, divineStrike: false, surgeUsed: false, frenzy: false };
  if (c.kind === 'pc') {
    const ch = charOf(state, c);
    events.push(...breathTick(state, c, 1));
    if (!ch.dead && ch.hp.cur <= 0 && !ch.stable) {
      const r = rollD20(rng, { lucky: RACES[ch.race]?.lucky }); const v = r.kept;
      let res;
      if (v === 20) { healCharacter(ch, 1); res = 'NATURAL 20 — regains 1 HP and is back on their feet!'; }
      else if (v === 1) { ch.deathSaves.f += 2; res = 'natural 1 — two failures'; }
      else if (v >= 10) { ch.deathSaves.s++; res = 'success'; }
      else { ch.deathSaves.f++; res = 'failure'; }
      if (ch.deathSaves.s >= 3) { ch.stable = true; ch.deathSaves = { s: 0, f: 0 }; res += ' — stabilized'; }
      if (ch.deathSaves.f >= 3) { ch.dead = true; res += ' — has died.'; }
      events.push({ kind: 'roll', actor: c.id, label: 'Death Save', d20: r.rolls, kept: v, mod: 0, total: v, sides: 20, result: res, crit: v === 20, fumble: v === 1 });
      events.push({ kind: 'combat', text: `💀 ${ch.name} makes a death saving throw: ${v} (${res}). [${ch.deathSaves.s}✓ ${ch.deathSaves.f}✗]` });
    }
  }
  return events;
}

// Underwater breath (PHB): hold breath for 1 + CON mod minutes (min 30 s), then survive CON mod rounds (min 1) before dropping to 0 HP.
// Creatures that don't breathe (e.g. Wechselkind) are never affected.
export function breathTick(state, c, rounds = 1) {
  const ev = []; if (!state.environment?.underwater || !optionOn('breathTracking', state.settings)) return ev;
  const ch = c.kind === 'pc' ? charOf(state, c) : c; if (!ch || ch.dead) return ev;
  const max = breathRounds(ch); if (max === Infinity) return ev;
  if (ch.breath == null) ch.breath = max;
  ch.breath -= rounds;
  if (ch.breath >= 0) { if (ch.breath <= 2) ev.push({ kind: 'combat', text: `🫧 ${ch.name} is nearly out of breath (${ch.breath} round${ch.breath === 1 ? '' : 's'} left).` }); return ev; }
  const debt = -ch.breath; const sr = suffocationRounds(ch); // rounds spent without air
  if (!ch.suffocating) { ch.suffocating = true; ev.push({ kind: 'combat', text: `😵 ${ch.name} runs out of air and begins to suffocate! (${sr} round${sr === 1 ? '' : 's'} before falling unconscious)`, big: true }); }
  if (debt > sr && ch.hp.cur > 0) {
    ch.hp.cur = 0; ch.hp.temp = 0; if (!ch.conditions.includes('unconscious')) ch.conditions.push('unconscious'); ch.deathSaves = { s: 0, f: 0 }; ch.stable = false;
    ev.push({ kind: 'combat', text: `💀 ${ch.name} drops to 0 HP from suffocation and is dying!`, big: true });
  }
  return ev;
}
export function resetBreath(ch) { delete ch.breath; delete ch.suffocating; }

function endTurnFor(state, c, rng) {
  const events = [];
  if (!c || isDown(state, c)) return events;
  // repeat saves vs ongoing conditions
  for (const e of [...effectsOf(state, c)]) {
    if (e.key === 'cond' && e.repeat) {
      const r = rollD20(rng); const total = r.kept + saveBonusOf(state, c, e.save);
      if (total >= e.dc && !autoFailSave(state, c, e.save)) { removeCond(state, c, e.cond); removeEff(state, c, x => x === e); events.push({ kind: 'combat', text: `${nameOf(state, c)} shakes off being ${e.cond} (${e.save.toUpperCase()} save ${total} vs DC ${e.dc}).` }); }
      else events.push({ kind: 'combat', text: `${nameOf(state, c)} remains ${e.cond} (${e.save.toUpperCase()} save ${total} vs DC ${e.dc}).` });
    }
    if (e.key === 'cond' && e.until === 'end' && e.owner === c.id) { removeCond(state, c, e.cond); removeEff(state, c, x => x === e); }
  }
  for (const t of Object.values(state.combat.combatants)) removeEff(state, t, e => {
    if (e.owner !== c.id) return false;
    let expire = false;
    if (e.until === 'end' && e.key !== 'cond') expire = true;
    if (e.until === 'endNext') { if (e.skipOnce) { e.skipOnce = false; return false; } expire = true; }
    if (expire && e.key === 'cond') removeCond(state, t, e.cond);
    return expire;
  });
  return events;
}

export function advanceTurn(state, rng, depth = 0) {
  const cb = state.combat; const events = [];
  if (!cb || cb.phase !== 'active') return events;
  if (cb.turn) { const prev = cb.combatants[cb.turn.id]; events.push(...endTurnFor(state, prev, rng)); }
  const endCheck = checkCombatEnd(state); if (endCheck) { events.push(...endCheck); return events; }
  for (let guard = 0; guard < 60; guard++) {
    cb.turnIndex++;
    if (cb.turnIndex >= cb.order.length) { cb.turnIndex = 0; cb.round++; events.push({ kind: 'combat', text: `— Round ${cb.round} —`, round: cb.round }); }
    const c = cb.combatants[cb.order[cb.turnIndex]];
    if (!c || c.fled || (c.kind !== 'pc' && c.dead)) continue;
    events.push(...startTurnFor(state, c, rng));
    if (c.kind === 'pc') {
      const ch = charOf(state, c);
      if (ch.dead) continue;
      if (ch.hp.cur <= 0) { events.push(...endTurnFor(state, c, rng)); continue; }
      if (incapacitated(state, c)) { events.push({ kind: 'combat', text: `${ch.name} is ${condsOf(state, c).join(', ')} and loses the turn.` }); events.push(...endTurnFor(state, c, rng)); continue; }
      events.push({ kind: 'turn', actor: c.id, text: `🎯 ${ch.name}'s turn.` });
      return events;
    }
    if (cb.surprise && cb.round === 1 && c.kind === 'enemy') { /* party surprised by enemies: enemies act normally */ }
    if (c.hp <= 0) continue;
    events.push(...npcTurn(state, c, rng));
    if (cb.phase === 'ended') return events;
    events.push(...endTurnFor(state, c, rng));
    const end = checkCombatEnd(state); if (end) { events.push(...end); return events; }
  }
  return events;
}

export function checkCombatEnd(state) {
  const cb = state.combat; if (!cb || cb.phase !== 'active') return null;
  const all = Object.values(cb.combatants);
  const enemiesLeft = all.filter(c => c.kind === 'enemy' && !isDown(state, c) && !c.fled);
  const pcsUp = all.filter(c => c.kind === 'pc' && !isDown(state, c));
  if (enemiesLeft.length && pcsUp.length) return null;
  cb.phase = 'ended';
  const defeated = all.filter(c => c.kind === 'enemy' && (c.dead || c.hp <= 0));
  const xpTotal = defeated.reduce((a, c) => a + (c.xp || 0), 0);
  cb.result = { victory: !enemiesLeft.length, defeated: defeated.map(c => c.name), fled: all.filter(c => c.fled).map(c => c.name), xpTotal, rounds: cb.round };
  return [{ kind: 'combat', text: !enemiesLeft.length ? `🏆 Victory! ${defeated.length} foe(s) defeated in ${cb.round} round(s).` : '☠️ The party has fallen...', big: true, combatEnd: true }];
}

// Companions' HP persist after combat
export function finishCombat(state) {
  const cb = state.combat; if (!cb) return null;
  for (const c of Object.values(cb.combatants)) if (c.companion) { const comp = (state.companions || []).find(x => x.id === c.id); if (comp) comp.hp = Math.max(0, c.hp); }
  for (const pid of Object.keys(state.characters)) { const ch = state.characters[pid]; if (!ch) continue; ch.effects = (ch.effects || []).filter(e => e.long); ch.conditions = (ch.conditions || []).filter(c => !['grappled', 'restrained', 'stunned', 'frightened', 'incapacitated', 'paralyzed', 'charmed', 'blinded', 'poisoned', 'invisible'].includes(c) && !(c === 'prone' && ch.hp.cur > 0)); ch.bardicDie = ch.bardicDie || null; ch.concentration = ch.concentration && ch.concentration.long ? ch.concentration : null; }
  const result = cb.result; state.combat = null; return result;
}

// ------------------------------------------------------------ attack resolution
function advantageFor(state, att, tgt, { ranged, melee, strMelee, weaponKey, longRange }) {
  let adv = false, dis = false; const notes = [];
  const aC = condsOf(state, att), tC = condsOf(state, tgt); const d = dist(att, tgt);
  if (aC.includes('invisible') || hasEff(state, att, 'invisible') || hasEff(state, att, 'hidden')) { adv = true; notes.push('unseen'); }
  if (['blinded', 'paralyzed', 'restrained', 'stunned', 'unconscious', 'petrified'].some(x => tC.includes(x))) { adv = true; notes.push('target ' + tC.find(x => ['blinded', 'paralyzed', 'restrained', 'stunned', 'unconscious', 'petrified'].includes(x))); }
  if (tC.includes('prone')) { if (d <= 5) { adv = true; notes.push('target prone'); } else { dis = true; notes.push('target prone at range'); } }
  if (hasEff(state, tgt, 'faerie_fire') || hasEff(state, tgt, 'guided')) { adv = true; notes.push('target outlined'); }
  if (hasEff(state, att, 'helped')) { adv = true; notes.push('helped'); }
  if (strMelee && hasEff(state, att, 'reckless')) { adv = true; notes.push('reckless'); }
  if (hasEff(state, tgt, 'reckless_open')) { adv = true; notes.push('target reckless'); }
  if ((att.traits || []).includes('pack_tactics') && friendsOf(state, att).some(f => dist(f, tgt) <= 5)) { adv = true; notes.push('pack tactics'); }
  if ((att.traits || []).includes('blood_frenzy') && hpOf(state, tgt) < maxHpOf(state, tgt)) { adv = true; notes.push('blood frenzy'); }
  { const bad = ['blinded', 'frightened', 'poisoned', 'prone', 'restrained'].filter(x => aC.includes(x) && !(x === 'blinded' && att.kind === 'pc' && (charOf(state, att).fightingStyles || []).includes('blind_fighting') && d <= 10)); if (bad.length) { dis = true; notes.push('attacker ' + bad[0]); } }
  const blindFight = att.kind === 'pc' && (charOf(state, att).fightingStyles || []).includes('blind_fighting') && d <= 10;
  if ((tC.includes('invisible') || hasEff(state, tgt, 'invisible')) && !aC.includes('blinded') && !blindFight) { dis = true; notes.push('target invisible'); }
  const goad = effectsOf(state, att).find(e => e.key === 'goaded'); if (goad && goad.by !== tgt.id) { dis = true; notes.push('goaded'); }
  if (effectsOf(state, att).some(e => e.key === 'feint' && e.target === tgt.id)) { adv = true; notes.push('feint'); }
  if (effectsOf(state, tgt).some(e => e.key === 'distracted' && e.by !== att.id)) { adv = true; notes.push('distracted'); }
  if (hasEff(state, tgt, 'dodge') && !incapacitated(state, tgt)) { dis = true; notes.push('target dodging'); }
  if (hasEff(state, tgt, 'blur')) { dis = true; notes.push('target blurred'); }
  if (longRange) { dis = true; notes.push('long range'); }
  if (ranged && foesOf(state, att).some(f => dist(f, att) <= 5 && !incapacitated(state, f))) { dis = true; notes.push('enemy adjacent'); }
  if (state.environment?.underwater) {
    const swims = att.kind === 'pc' ? itemGrants(charOf(state, att)).swim > 0 : att.speedObj?.swim;
    if (melee && !swims && !['dagger', 'javelin', 'shortsword', 'spear', 'trident', 'unarmed'].includes(weaponKey)) { dis = true; notes.push('underwater'); }
    if (ranged && !['light_crossbow', 'hand_crossbow', 'heavy_crossbow', 'net', 'javelin', 'spear', 'trident', 'dart'].includes(weaponKey)) { dis = true; notes.push('underwater'); }
  }
  return { adv, dis, notes };
}

// Applies damage to any combatant (PC or NPC). Returns text fragments.
export function damageCombatant(state, tgt, amount, type, rng, { crit = false, attacker = null, magical = false } = {}) {
  const out = [];
  if (state.environment?.underwater && type === 'fire') amount = Math.floor(amount / 2);
  if (tgt.kind === 'pc') {
    const ch = charOf(state, tgt);
    const r = applyDamageToCharacter(ch, amount, type, { crit, rng });
    if (ch._brokeConc) { delete ch._brokeConc; dropConcentration(state, tgt.id); }
    if (ch.hp.cur <= 0 && !ch.dead) dropConcentration(state, tgt.id);
    out.push(...r.events);
    return { dealt: r.dealt, notes: out };
  }
  let amt = amount;
  const nonmagicPhys = ['bludgeoning', 'piercing', 'slashing'].includes(type) && !magical;
  if (tgt.imm.includes(type)) { amt = 0; out.push('immune'); }
  else if (tgt.res.includes(type) && (nonmagicPhys || !['bludgeoning', 'piercing', 'slashing'].includes(type))) { amt = Math.floor(amt / 2); out.push('resisted'); }
  if (tgt.vuln.includes(type)) { amt *= 2; out.push('vulnerable!'); }
  tgt.hp -= amt;
  if (amt > 0 && condsOf(state, tgt).includes('unconscious') && effectsOf(state, tgt).some(e => e.key === 'cond' && e.cond === 'unconscious' && e.sleep)) { removeCond(state, tgt, 'unconscious'); removeEff(state, tgt, e => e.sleep); out.push('wakes up'); }
  if (tgt.hp <= 0) {
    if (tgt.traits.includes('undead_fortitude') && type !== 'radiant' && !crit) {
      const dc = 5 + amt; const r = rng(20) + mod(tgt.a[2]);
      if (r >= dc) { tgt.hp = 1; out.push(`Undead Fortitude! stays at 1 HP (CON ${r} vs DC ${dc})`); return { dealt: amt, notes: out }; }
    }
    tgt.hp = 0;
    if (tgt.kind === 'ally') { addCond(state, tgt, 'unconscious'); out.push('falls unconscious'); }
    else { tgt.dead = true; out.push('is defeated'); if (!state.combat.defeated.includes(tgt.id)) state.combat.defeated.push(tgt.id); }
    if (attacker?.kind === 'pc') { const ach = charOf(state, attacker); if (ach.cls === 'warlock' && ach.subclass === 'fiend' && tgt.kind === 'enemy') { const t = Math.max(1, mod(derive(ach).abilities.cha) + ach.level); ach.hp.temp = Math.max(ach.hp.temp, t); out.push(`${ach.name} gains ${t} temp HP (Dark One's Blessing)`); } }
  }
  return { dealt: amt, notes: out };
}

function dropConcentration(state, cid) {
  for (const t of Object.values(state.combat?.combatants || {})) removeEff(state, t, e => { if (e.conc === cid) { if (e.key === 'cond') removeCond(state, t, e.cond); return true; } return false; });
  const c = state.combat?.combatants[cid]; if (c?.kind === 'pc') charOf(state, c).concentration = null;
}

function attackRoll(state, att, tgt, { toHit, ranged, melee, strMelee, weaponKey, critRange = 20, label, longRange }, rng) {
  const { adv, dis, notes } = advantageFor(state, att, tgt, { ranged, melee, strMelee, weaponKey, longRange });
  const lucky = att.kind === 'pc' && RACES[charOf(state, att).race]?.lucky;
  const r = rollD20(rng, { adv, dis, lucky });
  let bonusDice = 0; const extra = [];
  const blessed = hasEff(state, att, 'bless'); const baned = hasEff(state, att, 'bane');
  if (blessed) { const b = rng(4); bonusDice += b; extra.push(`bless +${b}`); }
  if (baned) { const b = rng(4); bonusDice -= b; extra.push(`bane −${b}`); }
  const cover = coverBonus(state, att, tgt);
  const ac = acOf(state, tgt) + cover;
  const total = r.kept + toHit + bonusDice;
  const crit = r.kept >= critRange; const fumble = r.kept === 1;
  let hit = !fumble && (crit || total >= ac);
  const autoCrit = hit && melee && dist(att, tgt) <= 5 && condsOf(state, tgt).some(x => ['paralyzed', 'unconscious'].includes(x));
  removeEff(state, att, e => e.key === 'hidden' || e.key === 'helped');
  removeEff(state, tgt, e => e.key === 'guided' || (e.key === 'distracted' && e.by !== att.id));
  if (hasEff(state, att, 'invisible') && effectsOf(state, att).find(e => e.key === 'invisible' && !e.greater)) removeEff(state, att, e => e.key === 'invisible' && !e.greater);
  return { r, total, ac, cover, hit, crit: crit || autoCrit, fumble, notes: [...notes, ...extra, ...r.notes], toHit, bonusDice, label };
}

function tryShieldReaction(state, tgt, atk, rng) {
  if (tgt.kind !== 'pc' || tgt.reactionUsed || atk.crit) return false;
  const ch = charOf(state, tgt); if (ch.autoReactions === false) return false;
  if (!castableSpells(ch).leveled.includes('shield')) return false;
  if (!(atk.total >= atk.ac && atk.total < atk.ac + 5)) return false;
  const lvl = spendSlot(ch, 1); if (!lvl) return false;
  tgt.reactionUsed = true; ch.effects.push({ key: 'shield', until: 'start', owner: tgt.id });
  atk.ac += 5; atk.hit = false; return true;
}

// ------------------------------------------------------------ PC actions
// `internal` is only passed by the engine itself (reactions, Commander's Strike, Quick Toss) — never from client messages.
export function pcCombatAction(state, pid, action, rng, internal = null) {
  const cb = state.combat; if (!cb || cb.phase !== 'active') return { ok: false, error: 'No active combat.' };
  const me = cb.combatants[pid]; if (!me) return { ok: false, error: 'You are not in this fight.' };
  const isMyTurn = cb.turn?.id === pid;
  const ch = charOf(state, me); const d = derive(ch); const T = cb.turn; const ev = [];
  const need = (cond, msg) => { if (!cond) throw new Error(msg); };
  try {
    need(isMyTurn, 'It is not your turn.');
    need(ch.hp.cur > 0 && !ch.dead, 'You are down!');
    const tgt = action.target ? cb.combatants[action.target] : null;
    switch (action.type) {
      case 'move': {
        need(Number.isInteger(action.x) && Number.isInteger(action.y), 'Pick a square.');
        if (condsOf(state, me).includes('prone')) need(false, 'Stand up first (costs half your speed).');
        const best = reachable(state, me, T.moveLeft); const dest = best[key(action.x, action.y)];
        need(dest, 'You can\'t reach that square with your remaining movement.');
        need(!occupied(state, action.x, action.y, pid), 'That square is occupied.');
        const path = pathTo(best, action.x, action.y);
        let prev = { x: me.x, y: me.y }; let spent = 0; let evasive = null;
        if (action.evasive) { need(knowsManeuver(ch, 'evasive_footwork') && diceLeft(ch) > 0, 'You can\'t use Evasive Footwork now.'); const sd = spendSuperiority(ch, rng); evasive = { key: 'evasive', acBonus: sd.value, owner: pid }; ch.effects.push(evasive); ev.push({ kind: 'combat', text: `${ch.name} moves with evasive footwork (+${sd.value} AC while moving).` }); }
        for (const step of path.slice(1)) {
          if (!T.disengaged) for (const f of foesOf(state, me)) {
            if (!f.reactionUsed && !incapacitated(state, f) && dist(prev, f) <= 5 && dist(step, f) > 5) { f.reactionUsed = true; ev.push({ kind: 'combat', text: `${f.name} makes an opportunity attack as ${ch.name} moves away!` }); ev.push(...npcAttack(state, f, me, f.atk.find(a => !a.rng) || f.atk[0], rng)); }
          }
          if (ch.hp.cur <= 0) break;
          me.x = step.x; me.y = step.y; spent = step.cost; prev = step;
        }
        T.moveLeft -= spent; if (evasive) ch.effects = ch.effects.filter(e => e !== evasive);
        ev.push({ kind: 'move', actor: pid, text: `${ch.name} moves ${spent} ft.`, quiet: true });
        break;
      }
      case 'stand': { need(condsOf(state, me).includes('prone'), 'You are not prone.'); const cost = Math.ceil(T.speed / 2); need(T.moveLeft >= cost, 'Not enough movement to stand.'); T.moveLeft -= cost; removeCond(state, me, 'prone'); ev.push({ kind: 'combat', text: `${ch.name} gets back up.` }); break; }
      case 'attack': case 'offhand': case 'bonus_unarmed': case 'opportunity': {
        need(tgt && !isDown(state, tgt) && sideOf(tgt) !== 'party' || (tgt && action.allowFriendly), 'Choose a valid target.');
        const atkList = d.attacks; const w = atkList.find(a => a.id === action.weaponId) || atkList.find(a => a.equipped && a.key !== 'unarmed') || atkList.find(a => a.key === 'unarmed');
        need(w, 'No weapon.');
        const mv = action.maneuver && MANEUVERS[action.maneuver] ? action.maneuver : null;
        if (mv) { need(knowsManeuver(ch, mv), 'You don\'t know that maneuver.'); need(['onHit', 'preAttack'].includes(MANEUVERS[mv].use), `${MANEUVERS[mv].name} isn't used with an attack.`); need(diceLeft(ch) > 0, 'No superiority dice left.'); }
        if (mv === 'grappling_strike') need(!T.bonusUsed, 'Grappling Strike needs your bonus action.');
        if (internal?.noActionCost) { /* reaction or bonus-action attack resolved by the engine */ }
        else if (action.type === 'attack') {
          if (T.attacksLeft <= 0) { need(!T.actionUsed, 'You have already used your action.'); T.actionUsed = true; T.attacksLeft = d.attacksPerAction; }
          T.attacksLeft--;
        } else if (action.type === 'offhand') {
          need(!T.bonusUsed, 'Bonus action already used.'); need(T.attackedLight, 'Attack with a light melee weapon first.'); need(w.light && !w.ranged, 'Off-hand weapon must be light.'); T.bonusUsed = true;
        } else if (action.type === 'bonus_unarmed') {
          need(ch.cls === 'monk' || (ch.cls === 'barbarian' && hasEff(state, me, 'raging') && ch.subclass === 'berserker'), 'You can\'t make that bonus attack.');
          need(!T.bonusUsed, 'Bonus action already used.'); need(T.attackedMonk || ch.cls !== 'monk' ? true : false, 'Take the Attack action first.'); T.bonusUsed = true;
        }
        const d2 = dist(me, tgt);
        const thrown = w.thrown && d2 > 5;
        const isRanged = w.ranged || thrown;
        const reach = w.reach + (mv === 'lunging_attack' && !w.ranged ? 5 : 0); const range = w.range;
        if (internal?.mustBeThrown) need(w.thrown && !w.ranged, 'Quick Toss needs a thrown weapon.');
        if (isRanged) { need(range && d2 <= range[1], 'Target is out of range.'); if (state.environment?.underwater && d2 > range[0]) need(false, 'Underwater, ranged attacks beyond normal range automatically miss.'); }
        else need(d2 <= reach, `Target is out of reach (${d2} ft away). Move closer first.`);
        if (w.ranged && w.key !== 'sling' && w.key !== 'blowgun') { const ammoKey = WEAPONS[w.key]?.ammo; if (ammoKey) { const ammo = ch.inventory.find(i => i.key === ammoKey && i.qty > 0); need(ammo, `Out of ${ammoKey}!`); ammo.qty--; if (ammo.qty <= 0) ch.inventory = ch.inventory.filter(i => i !== ammo); } }
        const strMelee = !isRanged && w.abil === 'str';
        if (action.reckless && ch.cls === 'barbarian' && ch.level >= 2 && strMelee && !hasEff(state, me, 'reckless')) { ch.effects.push({ key: 'reckless', until: 'start', owner: pid }); ch.effects.push({ key: 'reckless_open', until: 'start', owner: pid }); }
        let toHit = w.toHit; if (hasEff(state, me, 'sacred_weapon')) toHit += Math.max(1, d.mods.cha);
        const longRange = isRanged && range && d2 > range[0];
        if (mv === 'lunging_attack') need(!isRanged, 'Lunging Attack is a melee maneuver.');
        let mvDie = null; if (mv === 'lunging_attack') mvDie = spendSuperiority(ch, rng);
        const feint = effectsOf(state, me).find(e => e.key === 'feint' && e.target === tgt.id);
        const atk = attackRoll(state, me, tgt, { toHit, ranged: isRanged, melee: !isRanged, strMelee, weaponKey: w.key, critRange: d.critRange, label: w.name, longRange }, rng);
        if (feint) removeEff(state, me, e => e === feint);
        // Precision Attack: spend a die only when it could turn this miss into a hit
        if (!atk.hit && !atk.fumble && action.precision && knowsManeuver(ch, 'precision_attack') && diceLeft(ch) > 0 && atk.total + maxDieOf(superiority(ch).die) >= atk.ac) {
          const sd = spendSuperiority(ch, rng); atk.total += sd.value; atk.notes.push(`Precision +${sd.value}`); atk.toHit += sd.value; atk.hit = atk.total >= atk.ac;
        }
        if (!isRanged && w.abil) { if (w.monk || w.key === 'unarmed') T.attackedMonk = true; if (w.light) T.attackedLight = true; }
        ev.push(rollEvent(pid, `${w.name} → ${tgt.name}`, atk));
        if (!atk.hit) { ev.push({ kind: 'combat', text: `${ch.name}'s ${w.name} ${atk.fumble ? 'fumbles wildly' : 'misses'} ${tgt.name}. (${atk.total} vs AC ${atk.ac})${mvDie ? ' The superiority die is spent.' : ''}` }); break; }
        // damage
        let dmgMod = action.type === 'offhand' && !ch.fightingStyles.includes('two_weapon') ? Math.min(0, w.dmgMod) : w.dmgMod;
        if (hasEff(state, me, 'raging') && strMelee) dmgMod += resourcesMax(ch).rage.bonus;
        const extraDice = [];
        if (atk.crit && !isRanged && ch.race === 'half_orc') extraDice.push(w.dmg.replace(/^(\d+)d/, '1d'));
        if (atk.crit && ch.cls === 'barbarian' && ch.level >= 9) extraDice.push(w.dmg.replace(/^(\d+)d/, (ch.level >= 17 ? '3' : ch.level >= 13 ? '2' : '1') + 'd'));
        const r = rollExpr(`${w.dmg}${dmgMod >= 0 ? '+' : ''}${dmgMod}`, rng, { crit: atk.crit, gwf: w.gwf, extraDice });
        let parts = [{ amt: r.total, type: w.type, label: w.name }];
        if (thrown && w.thrownDmgBonus) parts[0].amt += w.thrownDmgBonus;
        if (internal?.extraDmg) parts.push({ amt: internal.extraDmg.amt * (atk.crit ? 1 : 1), type: w.type, label: internal.extraDmg.label });
        if (feint?.die) parts.push({ amt: feint.die, type: w.type, label: 'Feinting Attack' });
        if (mvDie) parts.push({ amt: mvDie.value, type: w.type, label: MANEUVERS[mv].name });
        let onHitDie = null;
        if (mv && MANEUVERS[mv].use === 'onHit') { onHitDie = spendSuperiority(ch, rng); if (onHitDie && !['sweeping_attack', 'grappling_strike'].includes(mv)) parts.push({ amt: onHitDie.value, type: w.type, label: MANEUVERS[mv].name }); }
        // sneak attack
        if (ch.cls === 'rogue' && !T.sneakUsed && (w.finesse || isRanged) && (atk.r.mode === 'adv' || (atk.r.mode !== 'dis' && friendsOf(state, me).some(f => dist(f, tgt) <= 5 && !incapacitated(state, f))))) {
          const s = rollExpr(sneakDice(ch.level), rng, { crit: atk.crit }); T.sneakUsed = true; parts.push({ amt: s.total, type: w.type, label: 'Sneak Attack' });
        }
        if (ch.cls === 'ranger' && ch.subclass === 'hunter' && ch.level >= 3 && !T.colossusUsed && hpOf(state, tgt) < maxHpOf(state, tgt)) { const s = rollExpr('1d8', rng, { crit: atk.crit }); T.colossusUsed = true; parts.push({ amt: s.total, type: w.type, label: 'Colossus Slayer' }); }
        if (ch.cls === 'cleric' && ch.subclass === 'life' && ch.level >= 8 && !T.divineStrike) { const s = rollExpr(ch.level >= 14 ? '2d8' : '1d8', rng, { crit: atk.crit }); T.divineStrike = true; parts.push({ amt: s.total, type: 'radiant', label: 'Divine Strike' }); }
        if (ch.cls === 'paladin' && ch.level >= 11 && !isRanged) { const s = rollExpr('1d8', rng, { crit: atk.crit }); parts.push({ amt: s.total, type: 'radiant', label: 'Improved Smite' }); }
        if (hasEff(state, me, 'divine_favor')) { const s = rollExpr('1d4', rng, { crit: atk.crit }); parts.push({ amt: s.total, type: 'radiant', label: 'Divine Favor' }); }
        const mark = effectsOf(state, me).find(e => e.key === 'mark' && e.target === tgt.id);
        if (mark) { const s = rollExpr(mark.dice, rng, { crit: atk.crit }); parts.push({ amt: s.total, type: mark.type === 'weapon' ? w.type : mark.type, label: mark.name }); }
        if (action.smite && ch.cls === 'paladin' && ch.level >= 2 && !isRanged) {
          const lvl = spendSlot(ch, clamp(+action.smite, 1, 5));
          if (lvl) { let n = Math.min(5, 1 + lvl); if (['undead', 'fiend'].includes(tgt.type)) n++; const s = rollExpr(n + 'd8', rng, { crit: atk.crit }); parts.push({ amt: s.total, type: 'radiant', label: `Divine Smite (L${lvl})` }); }
        }
        const magical = !!w.magic || (w.key === 'unarmed' && ch.cls === 'monk' && ch.level >= 6);
        let totalDealt = 0; const notes = [];
        if (tgt.kind === 'pc' && atk.hit) { /* friendly fire */ }
        for (const p of parts) { const res = damageCombatant(state, tgt, p.amt, p.type, rng, { crit: atk.crit, attacker: me, magical }); totalDealt += res.dealt; notes.push(...res.notes); }
        ev.push({ kind: 'combat', text: `${atk.crit ? '💥 CRITICAL! ' : ''}${ch.name}'s ${w.name} ${verb(w.type, rng)} ${tgt.name} for ${totalDealt} damage${parts.length > 1 ? ' (' + parts.map(p => `${p.label} ${p.amt}`).join(', ') + ')' : ''}.${notes.length ? ' ' + [...new Set(notes)].join('; ') + '.' : ''}`, dmg: { target: tgt.id, amount: totalDealt, crit: atk.crit }, dice: r.dice });
        if (onHitDie) ev.push(...applyManeuverRider(state, me, tgt, mv, onHitDie, { atk, w, reach }, rng));
        // monk stunning strike
        if (action.stun && ch.cls === 'monk' && ch.level >= 5 && !isRanged && !isDown(state, tgt) && useResource(ch, 'ki')) {
          const dc = 8 + d.pb + d.mods.wis; const sv = rng(20) + saveBonusOf(state, tgt, 'con');
          if (sv < dc) { addCond(state, tgt, 'stunned'); effectsOf(state, tgt).push({ key: 'cond', cond: 'stunned', until: 'endNext', skipOnce: true, owner: pid }); ev.push({ kind: 'combat', text: `⚡ Stunning Strike! ${tgt.name} is stunned (CON ${sv} vs DC ${dc}).` }); }
          else ev.push({ kind: 'combat', text: `${tgt.name} resists the Stunning Strike (CON ${sv} vs DC ${dc}).` });
        }
        break;
      }
      case 'cast': ev.push(...castSpell(state, me, action, rng)); break;
      case 'dash': useActionOrBonus(T, action.bonus, ch, 'dash'); T.moveLeft += T.speed; ev.push({ kind: 'combat', text: `${ch.name} dashes.` }); break;
      case 'disengage': useActionOrBonus(T, action.bonus, ch, 'disengage'); T.disengaged = true; ev.push({ kind: 'combat', text: `${ch.name} disengages carefully.` }); break;
      case 'dodge': useActionOrBonus(T, action.bonus, ch, 'dodge'); ch.effects.push({ key: 'dodge', until: 'start', owner: pid }); ev.push({ kind: 'combat', text: `${ch.name} takes the Dodge action.` }); break;
      case 'hide': {
        useActionOrBonus(T, action.bonus, ch, 'hide');
        const r = rollD20(rng, { lucky: RACES[ch.race]?.lucky, reliable: ch.cls === 'rogue' && ch.level >= 11 && d.skills.stealth.prof }); const total = r.kept + d.skills.stealth.bonus;
        const best = Math.max(0, ...foesOf(state, me).map(f => f.pp || 10));
        ev.push({ kind: 'roll', actor: pid, label: 'Stealth (Hide)', d20: r.rolls, kept: r.kept, mod: d.skills.stealth.bonus, total, sides: 20, mode: r.mode });
        if (total > best) { ch.effects.push({ key: 'hidden', owner: pid }); ev.push({ kind: 'combat', text: `${ch.name} slips out of sight (Stealth ${total}). Next attack has advantage.` }); }
        else ev.push({ kind: 'combat', text: `${ch.name} tries to hide but is spotted (Stealth ${total}).` });
        break;
      }
      case 'help': { need(!T.actionUsed, 'Action already used.'); need(tgt && sideOf(tgt) === 'party' && tgt.id !== pid, 'Choose an ally.'); T.actionUsed = true; effectsOf(state, tgt).push({ key: 'helped', until: 'start', owner: pid }); ev.push({ kind: 'combat', text: `${ch.name} helps ${nameOf(state, tgt)} — their next attack has advantage.` }); break; }
      case 'grapple': case 'shove': {
        need(tgt && sideOf(tgt) === 'enemy' && dist(me, tgt) <= 5, 'Target must be an adjacent enemy.');
        if (T.attacksLeft <= 0) { need(!T.actionUsed, 'Action already used.'); T.actionUsed = true; T.attacksLeft = d.attacksPerAction; } T.attacksLeft--;
        const r = rollD20(rng, { lucky: RACES[ch.race]?.lucky }); const mine = r.kept + d.skills.athletics.bonus;
        const theirs = rng(20) + Math.max(mod(tgt.a[0]), mod(tgt.a[1]));
        ev.push({ kind: 'roll', actor: pid, label: `Athletics (${action.type})`, d20: r.rolls, kept: r.kept, mod: d.skills.athletics.bonus, total: mine, sides: 20 });
        if (mine > theirs) {
          if (action.type === 'grapple') { addCond(state, tgt, 'grappled'); ev.push({ kind: 'combat', text: `${ch.name} grapples ${tgt.name}! (${mine} vs ${theirs})` }); }
          else if (action.mode === 'push') { const dx = Math.sign(tgt.x - me.x), dy = Math.sign(tgt.y - me.y); if (passable(state, tgt.x + dx, tgt.y + dy) && !occupied(state, tgt.x + dx, tgt.y + dy)) { tgt.x += dx; tgt.y += dy; } ev.push({ kind: 'combat', text: `${ch.name} shoves ${tgt.name} back 5 ft! (${mine} vs ${theirs})` }); }
          else { addCond(state, tgt, 'prone'); ev.push({ kind: 'combat', text: `${ch.name} knocks ${tgt.name} prone! (${mine} vs ${theirs})` }); }
        } else ev.push({ kind: 'combat', text: `${tgt.name} resists ${ch.name}'s ${action.type} (${mine} vs ${theirs}).` });
        break;
      }
      case 'escape': {
        need(condsOf(state, me).includes('grappled') || condsOf(state, me).includes('restrained'), 'You are not held.'); need(!T.actionUsed, 'Action already used.'); T.actionUsed = true;
        const skill = d.skills.athletics.bonus >= d.skills.acrobatics.bonus ? 'athletics' : 'acrobatics'; const r = rollD20(rng); const total = r.kept + d.skills[skill].bonus; const dc = action.dc || 12;
        ev.push({ kind: 'roll', actor: pid, label: `Escape (${skill})`, d20: r.rolls, kept: r.kept, mod: d.skills[skill].bonus, total, sides: 20 });
        if (total >= dc) { removeCond(state, me, 'grappled'); removeCond(state, me, 'restrained'); ev.push({ kind: 'combat', text: `${ch.name} breaks free!` }); } else ev.push({ kind: 'combat', text: `${ch.name} struggles but can't break free.` });
        break;
      }
      case 'item': {
        const it = ch.inventory.find(i => i.id === action.itemId); need(it, 'Item not found.'); const info = itemInfo(it);
        need(info.use?.heal || info.use?.effect, 'That item can\'t be used in combat this way (describe it to the DM instead).');
        const thief = ch.cls === 'rogue' && ch.subclass === 'thief';
        if (thief && !T.bonusUsed && action.bonus) T.bonusUsed = true; else { need(!T.actionUsed, 'Action already used.'); T.actionUsed = true; }
        const target = tgt && sideOf(tgt) === 'party' ? tgt : me; need(dist(me, target) <= 5, 'Must be adjacent to administer.');
        it.qty--; if (it.qty <= 0) ch.inventory = ch.inventory.filter(i => i !== it);
        if (info.use.heal) { const r = rollExpr(info.use.heal, rng); const healed = healCombatant(state, target, r.total); ev.push({ kind: 'combat', text: `🧪 ${ch.name} uses ${info.name}${target !== me ? ' on ' + nameOf(state, target) : ''}: +${healed} HP.`, heal: { target: target.id, amount: healed } }); }
        else { effectsOf(state, target).push({ key: info.use.effect, long: true }); ev.push({ kind: 'combat', text: `${ch.name} uses ${info.name}.` }); }
        break;
      }
      case 'stabilize': {
        need(tgt && tgt.kind === 'pc' && dist(me, tgt) <= 5, 'Must be adjacent to a dying ally.'); const tch = charOf(state, tgt); need(tch.hp.cur <= 0 && !tch.dead && !tch.stable, 'They don\'t need stabilizing.');
        need(!T.actionUsed, 'Action already used.'); T.actionUsed = true;
        const kit = ch.inventory.find(i => i.key === 'healers_kit');
        if (kit) { tch.stable = true; tch.deathSaves = { s: 0, f: 0 }; ev.push({ kind: 'combat', text: `${ch.name} uses a healer's kit to stabilize ${tch.name}.` }); }
        else { const r = rollD20(rng); const total = r.kept + d.skills.medicine.bonus; ev.push({ kind: 'roll', actor: pid, label: 'Medicine (stabilize)', d20: r.rolls, kept: r.kept, mod: d.skills.medicine.bonus, total, sides: 20 }); if (total >= 10) { tch.stable = true; tch.deathSaves = { s: 0, f: 0 }; ev.push({ kind: 'combat', text: `${ch.name} stabilizes ${tch.name}.` }); } else ev.push({ kind: 'combat', text: `${ch.name} fails to stabilize ${tch.name}.` }); }
        break;
      }
      case 'feature': ev.push(...useFeature(state, me, action, rng)); break;
      case 'end_turn': ev.push({ kind: 'combat', text: `${ch.name} ends their turn.`, quiet: true }); ev.push(...advanceTurn(state, rng)); return { ok: true, events: ev };
      default: need(false, 'Unknown action.');
    }
  } catch (e) { return { ok: false, error: e.message }; }
  const end = checkCombatEnd(state); if (end) ev.push(...end);
  return { ok: true, events: ev };
}

function useActionOrBonus(T, bonus, ch, what) {
  if (bonus) {
    const ok = (ch.cls === 'rogue' && ch.level >= 2 && ['dash', 'disengage', 'hide'].includes(what));
    if (!ok) throw new Error('You can\'t do that as a bonus action.'); if (T.bonusUsed) throw new Error('Bonus action already used.'); T.bonusUsed = true; return;
  }
  if (T.actionUsed) throw new Error('Action already used.'); T.actionUsed = true;
}
function healCombatant(state, c, amt) { if (c.kind === 'pc') return healCharacter(charOf(state, c), amt); const before = c.hp; c.hp = Math.min(c.maxHp, c.hp + amt); if (c.hp > 0) removeCond(state, c, 'unconscious'); return c.hp - before; }
const maxDieOf = die => parseInt(String(die).replace(/^1?d/, ''), 10) || 8;
// Effects of on-hit maneuvers (die already spent; damage dice already added where applicable)
function applyManeuverRider(state, me, tgt, mv, die, { atk, w, reach }, rng) {
  const ev = []; const ch = charOf(state, me); const dc = maneuverDC(ch); const M = MANEUVERS[mv]; const T = state.combat.turn;
  const save = abil => rollSave(state, tgt, abil, rng);
  const largeOrSmaller = sizeRank(sizeOfC(state, tgt)) <= 3;
  if (isDown(state, tgt) && mv !== 'sweeping_attack') return ev;
  switch (mv) {
    case 'trip_attack': { if (!largeOrSmaller) { ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is too large to trip.` }); break; } const sv = save('str'); if (sv.total < dc || sv.fail) { addCond(state, tgt, 'prone'); ev.push({ kind: 'combat', text: `🦵 Trip Attack! ${nameOf(state, tgt)} falls prone (STR ${sv.total} vs DC ${dc}).` }); } else ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} keeps their footing (STR ${sv.total} vs DC ${dc}).` }); break; }
    case 'pushing_attack': { if (!largeOrSmaller) { ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is too large to push.` }); break; } const sv = save('str'); if (sv.total < dc || sv.fail) { const dx = Math.sign(tgt.x - me.x), dy = Math.sign(tgt.y - me.y); let moved = 0; for (let i = 0; i < 3; i++) { if (passable(state, tgt.x + dx, tgt.y + dy) && !occupied(state, tgt.x + dx, tgt.y + dy, tgt.id)) { tgt.x += dx; tgt.y += dy; moved += 5; } } ev.push({ kind: 'combat', text: `💥 Pushing Attack! ${nameOf(state, tgt)} is shoved ${moved} ft (STR ${sv.total} vs DC ${dc}).` }); } else ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} holds their ground (STR ${sv.total} vs DC ${dc}).` }); break; }
    case 'disarming_attack': { const sv = save('str'); if (sv.total < dc || sv.fail) { effectsOf(state, tgt).push({ key: 'disarmed', owner: tgt.id, rounds: 1 }); ev.push({ kind: 'combat', text: `🗡️ Disarming Attack! ${nameOf(state, tgt)} drops what they were holding (STR ${sv.total} vs DC ${dc}). The DM decides what fell and where.`, needsDMNote: true }); } else ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} keeps hold of their weapon (STR ${sv.total} vs DC ${dc}).` }); break; }
    case 'distracting_strike': effectsOf(state, tgt).push({ key: 'distracted', by: me.id, until: 'start', owner: me.id }); ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is distracted — the next attack against them by someone else has advantage.` }); break;
    case 'goading_attack': { const sv = save('wis'); if (sv.total < dc) { effectsOf(state, tgt).push({ key: 'goaded', by: me.id, until: 'endNext', skipOnce: true, owner: me.id }); ev.push({ kind: 'combat', text: `😠 ${nameOf(state, tgt)} is goaded into fighting ${ch.name} (WIS ${sv.total} vs DC ${dc}).` }); } else ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} ignores the taunt (WIS ${sv.total} vs DC ${dc}).` }); break; }
    case 'menacing_attack': { const sv = save('wis'); if ((sv.total < dc) && !(tgt.condImm || []).includes('frightened')) { addCond(state, tgt, 'frightened'); effectsOf(state, tgt).push({ key: 'cond', cond: 'frightened', until: 'endNext', skipOnce: true, owner: me.id }); ev.push({ kind: 'combat', text: `😱 ${nameOf(state, tgt)} is frightened of ${ch.name} (WIS ${sv.total} vs DC ${dc}).` }); } else ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is not intimidated (WIS ${sv.total} vs DC ${dc}).` }); break; }
    case 'maneuvering_attack': ev.push({ kind: 'combat', text: `↗️ Maneuvering Attack: your companion may use their reaction to move up to half their speed without provoking ${nameOf(state, tgt)} (tell the DM or move on your next turn).`, needsDMNote: true }); break;
    case 'sweeping_attack': {
      const other = foesOf(state, me).find(o => o.id !== tgt.id && dist(o, tgt) <= 5 && dist(o, me) <= reach && atk.total >= acOf(state, o));
      if (other) { const res = damageCombatant(state, other, die.value, w.type, rng, { attacker: me, magical: !!w.magic }); ev.push({ kind: 'combat', text: `🌀 Sweeping Attack! ${nameOf(state, other)} takes ${res.dealt} ${w.type}.`, dmg: { target: other.id, amount: res.dealt } }); }
      else ev.push({ kind: 'combat', text: 'Sweeping Attack finds no second target in reach (die spent).' });
      break;
    }
    case 'grappling_strike': {
      T.bonusUsed = true; const d = derive(ch); const r = rollD20(rng); const mine = r.kept + d.skills.athletics.bonus + die.value; const theirs = rng(20) + Math.max(mod(tgt.a?.[0] ?? 10), mod(tgt.a?.[1] ?? 10));
      if (!largeOrSmaller) ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is too large to grapple.` });
      else if (mine > theirs) { addCond(state, tgt, 'grappled'); ev.push({ kind: 'combat', text: `✊ Grappling Strike! ${ch.name} grapples ${nameOf(state, tgt)} (Athletics ${mine} vs ${theirs}).` }); }
      else ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} slips the grapple (Athletics ${mine} vs ${theirs}).` });
      break;
    }
  }
  return ev;
}
// A PC attacks outside the normal action economy (reactions, Commander's Strike, Quick Toss).
function freeAttack(state, attacker, target, rng, { weapon, melee = true, extraDmg = null, mustBeThrown = false } = {}) {
  const ach = charOf(state, attacker); const d = derive(ach);
  const w = weapon || d.attacks.filter(a => a.equipped && (melee ? !a.ranged : true) && (melee ? dist(attacker, target) <= a.reach : true)).sort((a, b) => averageExpr(b.dmg) + b.dmgMod - averageExpr(a.dmg) - a.dmgMod)[0];
  if (!w) return { ok: false, events: [] };
  const saveTurn = state.combat.turn; state.combat.turn = { ...(saveTurn || {}), id: attacker.id, actionUsed: false, attacksLeft: 1, bonusUsed: true, sneakUsed: saveTurn?.id === attacker.id ? saveTurn.sneakUsed : false };
  const res = pcCombatAction(state, attacker.id, { type: 'attack', weaponId: w.id, target: target.id }, rng, { noActionCost: true, extraDmg, mustBeThrown });
  state.combat.turn = saveTurn;
  return res.ok ? res : { ok: false, events: [], error: res.error };
}
function rollEvent(actor, label, atk) { return { kind: 'roll', actor, label, d20: atk.r.rolls, kept: atk.r.kept, mod: atk.toHit + (atk.bonusDice || 0), total: atk.total, vs: atk.ac, hit: atk.hit, crit: atk.crit, fumble: atk.fumble, mode: atk.r.mode, notes: atk.notes, sides: 20 }; }

// ------------------------------------------------------------ features
function useFeature(state, me, action, rng) {
  const cb = state.combat; const T = cb.turn; const ch = charOf(state, me); const d = derive(ch); const ev = [];
  const tgt = action.target ? cb.combatants[action.target] : null;
  const req = (c, m) => { if (!c) throw new Error(m); };
  const bonus = () => { req(!T.bonusUsed, 'Bonus action already used.'); T.bonusUsed = true; };
  const act = () => { req(!T.actionUsed, 'Action already used.'); T.actionUsed = true; };
  switch (action.key) {
    case 'second_wind': { req(resourcesMax(ch).second_wind, 'You lack Second Wind.'); bonus(); req(useResource(ch, 'second_wind'), 'Second Wind is spent.'); const r = rollExpr(`1d10+${ch.level}`, rng); const h = healCharacter(ch, r.total); ev.push({ kind: 'combat', text: `💨 ${ch.name} catches a Second Wind: +${h} HP.`, heal: { target: me.id, amount: h } }); break; }
    case 'action_surge': { req(useResource(ch, 'action_surge'), 'Action Surge is spent.'); req(!T.surgeUsed, 'Only once per turn.'); T.surgeUsed = true; T.actionUsed = false; T.attacksLeft = 0; ev.push({ kind: 'combat', text: `🔥 ${ch.name} surges with renewed vigor — an extra action!` }); break; }
    case 'rage': { req(ch.cls === 'barbarian', 'Only barbarians rage.'); req(!hasEff(state, me, 'raging'), 'Already raging.'); bonus(); req(useResource(ch, 'rage'), 'No rages left.'); ch.effects.push({ key: 'raging', rounds: 10, owner: me.id }); ev.push({ kind: 'combat', text: `😤 ${ch.name} flies into a RAGE! (+${resourcesMax(ch).rage.bonus} melee damage, resistance to physical damage)` }); break; }
    case 'flurry': {
      req(ch.cls === 'monk' && ch.level >= 2, 'Monks only.'); req(T.attackedMonk, 'Take the Attack action (with an unarmed strike or monk weapon) first.'); bonus(); req(useResource(ch, 'ki'), 'No ki left.');
      req(tgt && sideOf(tgt) === 'enemy', 'Choose a target.');
      ev.push({ kind: 'combat', text: `👊 ${ch.name} unleashes a Flurry of Blows!` });
      for (let i = 0; i < 2; i++) {
        if (isDown(state, tgt)) break; T.bonusUsed = false;
        const res = pcCombatAction(state, me.id, { type: 'bonus_unarmed', weaponId: 'unarmed', target: tgt.id }, rng); if (res.ok) ev.push(...res.events);
        if (ch.subclass === 'open_hand' && res.ok && res.events.some(e => e.dmg) && !isDown(state, tgt)) { const dc = 8 + d.pb + d.mods.wis; const sv = rng(20) + saveBonusOf(state, tgt, 'dex'); if (sv < dc) { addCond(state, tgt, 'prone'); ev.push({ kind: 'combat', text: `${tgt.name} is knocked prone (Open Hand).` }); } }
      }
      T.bonusUsed = true; break;
    }
    case 'patient_defense': { req(ch.cls === 'monk' && ch.level >= 2, 'Monks only.'); bonus(); req(useResource(ch, 'ki'), 'No ki left.'); ch.effects.push({ key: 'dodge', until: 'start', owner: me.id }); ev.push({ kind: 'combat', text: `${ch.name} adopts a patient, defensive stance (Dodge).` }); break; }
    case 'step_of_wind': { req(ch.cls === 'monk' && ch.level >= 2, 'Monks only.'); bonus(); req(useResource(ch, 'ki'), 'No ki left.'); T.moveLeft += T.speed; T.disengaged = true; ev.push({ kind: 'combat', text: `${ch.name} moves like the wind (Dash + Disengage).` }); break; }
    case 'lay_on_hands': {
      req(ch.cls === 'paladin', 'Paladins only.'); const target = tgt || me; req(sideOf(target) === 'party' && dist(me, target) <= 5, 'Touch an adjacent ally.');
      const max = resourcesMax(ch).lay_on_hands.max - (ch.resources.lay_on_hands || 0); const amt = clamp(parseInt(action.amount, 10) || Math.min(max, maxHpOf(state, target) - hpOf(state, target)), 1, max);
      req(max > 0, 'Your pool is empty.'); act(); ch.resources.lay_on_hands = (ch.resources.lay_on_hands || 0) + amt; const h = healCombatant(state, target, amt);
      ev.push({ kind: 'combat', text: `✋ ${ch.name} lays hands on ${nameOf(state, target)}: +${h} HP.`, heal: { target: target.id, amount: h } }); break;
    }
    case 'breath_weapon': {
      req(ch.race === 'dragonborn' && ch.ancestry, 'Dragonborn only.'); act(); req(useResource(ch, 'breath_weapon'), 'Breath weapon is recharging.');
      const anc = { black: ['acid', 'dex'], blue: ['lightning', 'dex'], brass: ['fire', 'dex'], bronze: ['lightning', 'dex'], copper: ['acid', 'dex'], gold: ['fire', 'dex'], green: ['poison', 'con'], red: ['fire', 'dex'], silver: ['cold', 'con'], white: ['cold', 'con'] }[ch.ancestry];
      const dice = ch.level >= 16 ? '5d6' : ch.level >= 11 ? '4d6' : ch.level >= 6 ? '3d6' : '2d6'; const dc = 8 + d.mods.con + d.pb;
      const targets = (action.targets || []).map(id => cb.combatants[id]).filter(t => t && !isDown(state, t) && dist(me, t) <= 15).slice(0, 4);
      req(targets.length, 'Choose targets within 15 ft.');
      const r = rollExpr(dice, rng); ev.push({ kind: 'combat', text: `🐉 ${ch.name} exhales ${anc[0]}! (${dice} = ${r.total}, DC ${dc} ${anc[1].toUpperCase()})` });
      for (const t of targets) { const sv = rng(20) + saveBonusOf(state, t, anc[1]); const ok = sv >= dc && !autoFailSave(state, t, anc[1]); const res = damageCombatant(state, t, ok ? Math.floor(r.total / 2) : r.total, anc[0], rng, { attacker: me, magical: true }); ev.push({ kind: 'combat', text: `${nameOf(state, t)} ${ok ? 'partly dodges' : 'is caught'} (save ${sv}): ${res.dealt} ${anc[0]}. ${res.notes.join('; ')}`, dmg: { target: t.id, amount: res.dealt } }); }
      break;
    }
    case 'bardic_inspiration': {
      req(ch.cls === 'bard', 'Bards only.'); req(tgt && tgt.kind === 'pc' && tgt.id !== me.id, 'Inspire your companion.'); bonus(); req(useResource(ch, 'bardic_inspiration'), 'No inspiration left.');
      const die = resourcesMax(ch).bardic_inspiration.die; charOf(state, tgt).bardicDie = die; ev.push({ kind: 'combat', text: `🎵 ${ch.name} inspires ${nameOf(state, tgt)} (${die}).` }); break;
    }
    case 'turn_undead': {
      req(['cleric', 'paladin'].includes(ch.cls) && resourcesMax(ch).channel_divinity, 'You lack Channel Divinity.'); act(); req(useResource(ch, 'channel_divinity'), 'Channel Divinity spent.');
      const dc = d.spell?.dc || 8 + d.pb + d.mods.wis; const destroyCr = ch.level >= 17 ? 4 : ch.level >= 14 ? 3 : ch.level >= 11 ? 2 : ch.level >= 8 ? 1 : ch.level >= 5 ? 0.5 : -1;
      ev.push({ kind: 'combat', text: `✨ ${ch.name} presents a holy symbol: undead must flee! (WIS DC ${dc})` });
      for (const t of foesOf(state, me).filter(f => f.type === 'undead' && dist(me, f) <= 30)) {
        const sv = rng(20) + saveBonusOf(state, t, 'wis');
        if (sv < dc) { const cr = parseCr(t.cr); if (cr <= destroyCr) { t.hp = 0; t.dead = true; ev.push({ kind: 'combat', text: `${t.name} crumbles to dust!` }); } else { addCond(state, t, 'frightened'); effectsOf(state, t).push({ key: 'cond', cond: 'frightened', rounds: 10, owner: t.id, turned: true }); ev.push({ kind: 'combat', text: `${t.name} is turned and flees in terror (save ${sv}).` }); } }
        else ev.push({ kind: 'combat', text: `${t.name} resists the turning (save ${sv}).` });
      }
      break;
    }
    case 'sacred_weapon': { req(ch.cls === 'paladin' && ch.subclass === 'devotion' && ch.level >= 3, 'Devotion paladins only.'); act(); req(useResource(ch, 'channel_divinity'), 'Channel Divinity spent.'); ch.effects.push({ key: 'sacred_weapon', rounds: 10, owner: me.id }); ev.push({ kind: 'combat', text: `${ch.name}'s weapon blazes with holy light (+${Math.max(1, d.mods.cha)} to hit).` }); break; }
    case 'preserve_life': {
      req(ch.cls === 'cleric' && ch.subclass === 'life', 'Life clerics only.'); act(); req(useResource(ch, 'channel_divinity'), 'Channel Divinity spent.');
      let pool = 5 * ch.level; for (const f of [me, ...friendsOf(state, me)].filter(f => dist(me, f) <= 30)) { const cap = Math.floor(maxHpOf(state, f) / 2) - hpOf(state, f); if (cap <= 0 || pool <= 0) continue; const amt = Math.min(cap, pool); pool -= amt; const h = healCombatant(state, f, amt); ev.push({ kind: 'combat', text: `✨ Preserve Life restores ${h} HP to ${nameOf(state, f)}.`, heal: { target: f.id, amount: h } }); }
      break;
    }
    case 'frenzy': { req(ch.cls === 'barbarian' && ch.subclass === 'berserker' && hasEff(state, me, 'raging'), 'Must be a raging berserker.'); req(tgt, 'Choose a target.'); const res = pcCombatAction(state, me.id, { type: 'bonus_unarmed', weaponId: action.weaponId, target: tgt.id }, rng); if (!res.ok) throw new Error(res.error); ev.push(...res.events); break; }
    case 'feint': {
      req(knowsManeuver(ch, 'feinting_attack'), 'You don\'t know Feinting Attack.'); req(tgt && sideOf(tgt) === 'enemy' && dist(me, tgt) <= 5, 'Feint at an enemy within 5 ft.'); req(diceLeft(ch) > 0, 'No superiority dice left.');
      bonus(); const sd = spendSuperiority(ch, rng); ch.effects.push({ key: 'feint', target: tgt.id, die: sd.value, until: 'end', owner: me.id });
      ev.push({ kind: 'combat', text: `🤺 ${ch.name} feints at ${nameOf(state, tgt)} — advantage on the next attack (+${sd.value} damage on a hit).` }); break;
    }
    case 'rally': {
      req(knowsManeuver(ch, 'rally'), 'You don\'t know Rally.'); req(tgt && sideOf(tgt) === 'party' && tgt.id !== me.id, 'Choose a companion.'); req(diceLeft(ch) > 0, 'No superiority dice left.');
      bonus(); const sd = spendSuperiority(ch, rng); const amt = Math.max(0, sd.value + d.mods.cha);
      if (tgt.kind === 'pc') { const tc = charOf(state, tgt); tc.hp.temp = Math.max(tc.hp.temp, amt); } else tgt.tempHp = Math.max(tgt.tempHp || 0, amt);
      ev.push({ kind: 'combat', text: `📣 ${ch.name} rallies ${nameOf(state, tgt)}: ${amt} temporary HP.` }); break;
    }
    case 'commanders_strike': {
      req(knowsManeuver(ch, 'commanders_strike'), 'You don\'t know Commander\'s Strike.'); req(diceLeft(ch) > 0, 'No superiority dice left.');
      const ally = tgt; const foe = action.enemy ? cb.combatants[action.enemy] : null;
      req(ally && sideOf(ally) === 'party' && ally.id !== me.id && !isDown(state, ally) && !ally.reactionUsed && !incapacitated(state, ally), 'Choose a companion who can use their reaction.');
      req(foe && sideOf(foe) === 'enemy' && !isDown(state, foe), 'Choose an enemy for your companion to strike.');
      req(!T.bonusUsed, 'Commander\'s Strike needs your bonus action.');
      if (T.attacksLeft <= 0) { req(!T.actionUsed, 'You need an attack left from your Attack action.'); T.actionUsed = true; T.attacksLeft = d.attacksPerAction; }
      T.attacksLeft--; T.bonusUsed = true; const sd = spendSuperiority(ch, rng); ally.reactionUsed = true;
      ev.push({ kind: 'combat', text: `🎺 ${ch.name} directs ${nameOf(state, ally)} to strike ${nameOf(state, foe)}!` });
      if (ally.kind === 'pc') { const r = freeAttack(state, ally, foe, rng, { melee: false, extraDmg: { amt: sd.value, label: "Commander's Strike" } }); if (r.ok) ev.push(...r.events); else ev.push({ kind: 'combat', text: `${nameOf(state, ally)} has no weapon that can reach.` }); }
      else { const a = (ally.atk || []).find(x => (x.rng ? dist(ally, foe) <= x.rng[1] : dist(ally, foe) <= (x.r || 5))); if (a) ev.push(...npcAttack(state, ally, foe, a, rng, sd.value)); else ev.push({ kind: 'combat', text: `${nameOf(state, ally)} can't reach ${nameOf(state, foe)}.` }); }
      break;
    }
    case 'bait_and_switch': {
      req(knowsManeuver(ch, 'bait_and_switch'), 'You don\'t know Bait and Switch.'); req(diceLeft(ch) > 0, 'No superiority dice left.');
      req(tgt && sideOf(tgt) === 'party' && tgt.id !== me.id && dist(me, tgt) <= 5 && !incapacitated(state, tgt), 'Choose a willing companion within 5 ft.');
      req(T.moveLeft >= 5, 'Needs 5 ft of movement.'); T.moveLeft -= 5;
      const sd = spendSuperiority(ch, rng); [me.x, tgt.x] = [tgt.x, me.x]; [me.y, tgt.y] = [tgt.y, me.y];
      const who = action.who === 'ally' ? tgt : me; effectsOf(state, who).push({ key: 'bait_ac', acBonus: sd.value, until: 'start', owner: me.id });
      ev.push({ kind: 'combat', text: `🔄 ${ch.name} swaps places with ${nameOf(state, tgt)}; ${nameOf(state, who)} gains +${sd.value} AC until ${ch.name}'s next turn.` }); break;
    }
    case 'quick_toss': {
      req(knowsManeuver(ch, 'quick_toss'), 'You don\'t know Quick Toss.'); req(diceLeft(ch) > 0, 'No superiority dice left.'); req(tgt && sideOf(tgt) === 'enemy', 'Choose an enemy.'); bonus();
      const wpn = d.attacks.find(a => a.id === action.weaponId && a.thrown && !a.ranged) || d.attacks.find(a => a.thrown && !a.ranged && a.key !== 'unarmed');
      req(wpn, 'You need a thrown weapon (dagger, handaxe, javelin, spear…).'); req(dist(me, tgt) <= wpn.range[1], 'Target is out of throwing range.');
      const sd = spendSuperiority(ch, rng); ev.push({ kind: 'combat', text: `🪓 ${ch.name} makes a Quick Toss!` });
      const r = freeAttack(state, me, tgt, rng, { weapon: wpn, melee: false, extraDmg: { amt: sd.value, label: 'Quick Toss' }, mustBeThrown: true }); if (!r.ok) throw new Error(r.error || 'Quick Toss failed.'); ev.push(...r.events);
      T.bonusUsed = true; break;
    }
    default: throw new Error('Use that ability by describing it to the DM.');
  }
  return ev;
}

// ------------------------------------------------------------ spells in combat
function parseCr(cr) { const s = String(cr || '0'); if (s.includes('/')) { const [a, b] = s.split('/'); return (+a) / (+b || 1); } return +s || 0; }
function cantripTier(level) { return level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1; }
function scaleDice(expr, mult) { return expr.replace(/(\d+)d(\d+)/g, (m, n, d) => `${n * mult}d${d}`); }
function upcast(expr, up, levels) { if (!up || levels <= 0) return expr; return expr + '+' + up.replace(/^(\d+)d/, (m, n) => `${n * levels}d`); }

export function castSpell(state, me, action, rng) {
  const cb = state.combat; const T = cb.turn; const ch = charOf(state, me); const d = derive(ch); const ev = [];
  const sp = SPELLS[action.spell]; if (!sp) throw new Error('Unknown spell.');
  const known = castableSpells(ch); const isCantrip = sp.l === 0;
  if (!(isCantrip ? known.cantrips : known.leveled).includes(action.spell)) throw new Error('You don\'t have that spell ready.');
  if (sp.ct === 'r') throw new Error('Reaction spells trigger automatically when allowed (e.g., Shield).');
  if (!['a', 'ba'].includes(sp.ct)) throw new Error(`${sp.n} takes too long to cast in combat.`);
  const sc = spellcasting(ch) || { dc: 8 + d.pb + d.mods.cha, attack: d.pb + d.mods.cha, mod: d.mods.cha };
  if (sp.ct === 'ba') { if (T.bonusUsed) throw new Error('Bonus action already used.'); if (T.actionSpell && !isCantrip) throw new Error('After casting a leveled spell as an action you can only cast a cantrip with your bonus action.'); }
  else { if (T.actionUsed) throw new Error('Action already used.'); if (T.bonusSpell && !isCantrip) throw new Error('You cast a bonus-action spell; your action spell must be a cantrip.'); }
  let slotLevel = 0; const rres = !isCantrip ? racialSpellResource(ch, action.spell) : null;
  if (rres && (resourcesMax(ch)[rres.resource]?.max || 0) - (ch.resources[rres.resource] || 0) > 0 && (!spellcasting(ch) || action.useRacial !== false)) { useResource(ch, rres.resource); slotLevel = sp.l; ev.push({ kind: 'combat', text: `(${resourcesMax(ch)[rres.resource].name}: no spell slot used. ${rres.note || ''})`, quiet: false }); }
  else if (!isCantrip && rres && !spellcasting(ch)) throw new Error(`${resourcesMax(ch)[rres.resource].name} is spent until your next long rest.`);
  else if (!isCantrip) {
    const want = clamp(parseInt(action.level, 10) || sp.l, sp.l, 9);
    const avail = slotsAvailable(ch); if (!Object.entries(avail).some(([l, n]) => +l >= want && n > 0)) throw new Error(`No spell slots of level ${want}+ left.`);
    slotLevel = spendSlot(ch, want); if (!slotLevel) throw new Error('No spell slot available.');
  }
  if (sp.ct === 'ba') { T.bonusUsed = true; T.bonusSpell = true; } else { T.actionUsed = true; if (!isCantrip) T.actionSpell = true; }
  removeEff(state, me, e => e.key === 'invisible' && !e.greater); removeEff(state, me, e => e.key === 'hidden');
  if (sp.c) { if (ch.concentration) { ev.push({ kind: 'combat', text: `${ch.name} drops concentration on ${ch.concentration.name}.`, quiet: true }); dropConcentration(state, me.id); } ch.concentration = { spell: action.spell, name: sp.n }; }
  const m = sp.m; const above = slotLevel ? slotLevel - sp.l : 0;
  const lvlTxt = slotLevel ? ` (level ${slotLevel} slot)` : '';
  ev.push({ kind: 'combat', text: `✨ ${ch.name} casts ${sp.n}${lvlTxt}.`, spell: action.spell });
  const targets = (action.targets || []).map(id => cb.combatants[id]).filter(Boolean);
  const range = sp.rng === 0 ? 15 : sp.rng;
  const inRange = t => dist(me, t) <= Math.max(5, range);
  if (!m) { ev.push({ kind: 'combat', text: `The DM will resolve the effect of ${sp.n}.`, needsDM: true }); return ev; }
  const empowered = (type) => { let b = 0; if (ch.cls === 'wizard' && ch.subclass === 'evocation' && ch.level >= 10 && sp.school === 'Evocation') b += d.mods.int; if (ch.cls === 'sorcerer' && ch.subclass === 'draconic' && ch.level >= 6 && ch.ancestry && type === ({ black: 'acid', blue: 'lightning', brass: 'fire', bronze: 'lightning', copper: 'acid', gold: 'fire', green: 'poison', red: 'fire', silver: 'cold', white: 'cold' })[ch.ancestry]) b += d.mods.cha; return b; };
  if (m.atk) {
    let shots = m.rays ? m.rays + Math.max(0, above) : m.beams ? cantripTier(ch.level) : 1;
    let dice = m.cs ? scaleDice(m.dmg, cantripTier(ch.level)) : upcast(m.dmg, m.up, above);
    const valid = targets.filter(t => !isDown(state, t) && inRange(t)); if (!valid.length) throw new Error('Choose a target in range.');
    let addedEmp = false;
    for (let i = 0; i < shots; i++) {
      const t = valid[i % valid.length]; if (isDown(state, t)) continue;
      const atk = attackRoll(state, me, t, { toHit: sc.attack, ranged: m.atk === 'r', melee: m.atk === 'm', weaponKey: 'spell', label: sp.n }, rng);
      ev.push(rollEvent(me.id, `${sp.n} → ${nameOf(state, t)}`, atk));
      if (!atk.hit) { ev.push({ kind: 'combat', text: `${sp.n} misses ${nameOf(state, t)}.` }); continue; }
      let bonus = 0; if (m.addMod) bonus += sc.mod; if (action.spell === 'eldritch_blast' && (ch.invocations || []).includes('agonizing_blast')) bonus += d.mods.cha; if (!addedEmp) { bonus += empowered(m.t); addedEmp = true; }
      const r = rollExpr(dice + (bonus ? '+' + bonus : ''), rng, { crit: atk.crit });
      const res = damageCombatant(state, t, r.total, m.t, rng, { crit: atk.crit, attacker: me, magical: true });
      ev.push({ kind: 'combat', text: `${atk.crit ? '💥 CRITICAL! ' : ''}${sp.n} ${verb(m.t, rng)} ${nameOf(state, t)} for ${res.dealt} ${m.t}. ${res.notes.join('; ')}`, dmg: { target: t.id, amount: res.dealt, crit: atk.crit } });
      if (m.onhit === 'guided') effectsOf(state, t).push({ key: 'guided', until: 'end', owner: me.id });
      if (m.drain) { const h = healCharacter(ch, Math.floor(res.dealt / 2)); if (h) ev.push({ kind: 'combat', text: `${ch.name} drains ${h} HP.` }); }
      if (action.spell === 'ray_of_frost' && t.kind !== 'pc') effectsOf(state, t).push({ key: 'slowed', until: 'start', owner: me.id });
    }
  } else if (m.auto) {
    const darts = m.auto + Math.max(0, above) * (m.up || 0); const valid = targets.filter(t => !isDown(state, t) && inRange(t)); if (!valid.length) throw new Error('Choose a target in range.');
    const tally = {}; let emp = empowered(m.t);
    for (let i = 0; i < darts; i++) { const t = valid[i % valid.length]; const r = rollExpr(m.dmg, rng); const res = damageCombatant(state, t, r.total + (i === 0 ? emp : 0), m.t, rng, { attacker: me, magical: true }); tally[t.id] = (tally[t.id] || 0) + res.dealt; }
    for (const [id, amt] of Object.entries(tally)) ev.push({ kind: 'combat', text: `${darts > 1 ? 'Glowing darts strike' : 'A dart strikes'} ${nameOf(state, cb.combatants[id])} for ${amt} force.`, dmg: { target: id, amount: amt } });
  } else if (m.save) {
    const maxT = m.area ? m.area : (m.targets || 1) + (m.targets ? 0 : 0);
    const valid = targets.filter(t => !isDown(state, t) && inRange(t)).slice(0, Math.max(1, maxT + (m.area ? 0 : Math.max(0, above) * 0)));
    if (!valid.length) throw new Error('Choose targets in range.');
    let dmgRoll = null;
    if (m.dmg) { const dice = m.cs ? scaleDice(m.dmg, cantripTier(ch.level)) : upcast(m.dmg, m.up, above); dmgRoll = rollExpr(dice + (empowered(m.t) ? '+' + empowered(m.t) : ''), rng); ev.push({ kind: 'combat', text: `${sp.n}: ${m.save.toUpperCase()} save DC ${sc.dc}${dmgRoll ? `, ${dmgRoll.total} ${m.t} damage` : ''}.`, dice: dmgRoll.dice }); }
    for (const t of valid) {
      let sv = rng(20) + saveBonusOf(state, t, m.save);
      if (t.kind !== 'pc' && hasEff(state, t, 'bane')) sv -= rng(4);
      const ok = sv >= sc.dc && !autoFailSave(state, t, m.save);
      let txt = `${nameOf(state, t)} ${ok ? 'succeeds' : 'fails'} (${m.save.toUpperCase()} ${sv})`;
      if (dmgRoll) {
        let amt = dmgRoll.total;
        const potent = m.cs && ch.cls === 'wizard' && ch.subclass === 'evocation' && ch.level >= 6;
        if (ok) amt = (m.half || potent) ? Math.floor(amt / 2) : 0;
        const res = damageCombatant(state, t, amt, m.t, rng, { attacker: me, magical: true }); txt += `: ${res.dealt} ${m.t}. ${res.notes.join('; ')}`;
        ev.push({ kind: 'combat', text: txt, dmg: { target: t.id, amount: res.dealt } });
        if (action.spell === 'thunderwave' && !ok && !isDown(state, t)) { const dx = Math.sign(t.x - me.x), dy = Math.sign(t.y - me.y); for (let s = 0; s < 2; s++) if (passable(state, t.x + dx, t.y + dy) && !occupied(state, t.x + dx, t.y + dy)) { t.x += dx; t.y += dy; } }
      } else ev.push({ kind: 'combat', text: txt + '.' });
      if (!ok && !isDown(state, t)) {
        if (m.cond && !(t.condImm || []).includes(m.cond)) { addCond(state, t, m.cond); effectsOf(state, t).push({ key: 'cond', cond: m.cond, save: m.save, dc: sc.dc, repeat: !!m.repeat, conc: sp.c ? me.id : undefined, until: sp.c ? undefined : 'end', owner: t.id }); ev.push({ kind: 'combat', text: `${nameOf(state, t)} is ${m.cond}!` }); }
        if (m.effect) effectsOf(state, t).push({ key: m.effect, conc: sp.c ? me.id : undefined, owner: me.id });
        if (action.spell === 'vicious_mockery') effectsOf(state, t).push({ key: 'mocked', until: 'end', owner: t.id });
      }
    }
  } else if (m.heal) {
    const valid = (targets.length ? targets : [me]).filter(t => sideOf(t) === 'party' && dist(me, t) <= Math.max(5, sp.rng)).slice(0, m.targets || 1);
    if (!valid.length) throw new Error('Choose an ally in range.');
    for (const t of valid) {
      let expr = upcast(m.heal, m.up, above); if (m.mod) expr += '+' + Math.max(0, sc.mod);
      if (ch.cls === 'cleric' && ch.subclass === 'life') expr += '+' + (2 + (slotLevel || sp.l));
      const r = rollExpr(expr, rng); const h = healCombatant(state, t, r.total);
      ev.push({ kind: 'combat', text: `💚 ${nameOf(state, t)} regains ${h} HP.`, heal: { target: t.id, amount: h } });
    }
  } else if (m.temp) {
    const valid = m.self ? [me] : (targets.length ? targets : [me]).filter(t => sideOf(t) === 'party').slice(0, m.targets || 1);
    for (const t of valid) { const r = rollExpr(m.temp + (above && m.up ? '+' + (parseInt(m.up, 10) * above) : ''), rng); if (t.kind === 'pc') { const tc = charOf(state, t); tc.hp.temp = Math.max(tc.hp.temp, r.total); } ev.push({ kind: 'combat', text: `${nameOf(state, t)} gains ${r.total} temporary HP.` }); }
  } else if (m.buff) {
    const valid = m.self ? [me] : (targets.length ? targets : [me]).filter(t => inRange(t)).slice(0, (m.targets || 1) + (sp.l === 1 && m.targets ? Math.max(0, above) : 0));
    for (const t of valid) {
      const eff = { key: m.buff, conc: sp.c ? me.id : undefined, owner: me.id, long: ['mage_armor', 'water_breathing'].includes(m.buff) };
      if (m.buff === 'shield') { eff.until = 'start'; delete eff.conc; }
      if (m.buff === 'invisible' && sp.l === 4) eff.greater = true;
      if (!sp.c && !eff.long && !eff.until) eff.rounds = 10;
      effectsOf(state, t).push(eff);
      ev.push({ kind: 'combat', text: `${nameOf(state, t)} is affected by ${sp.n}.` });
    }
  } else if (m.mark) {
    const t = targets[0]; if (!t || !inRange(t)) throw new Error('Choose a target in range.');
    ch.effects.push({ key: 'mark', target: t.id, dice: m.mark, type: m.t, name: sp.n, conc: me.id, owner: me.id });
    ev.push({ kind: 'combat', text: `${ch.name} marks ${nameOf(state, t)} with ${sp.n}.` });
  } else if (m.pool) {
    let pool = rollExpr(upcast(m.pool, m.up, above), rng).total; ev.push({ kind: 'combat', text: `${sp.n} affects ${pool} hit points of creatures.` });
    const valid = targets.filter(t => !isDown(state, t) && inRange(t) && !(m.cond === 'unconscious' && (t.type === 'undead' || t.condImm?.includes('charmed')))).sort((a, b) => hpOf(state, a) - hpOf(state, b));
    for (const t of valid) { if (hpOf(state, t) > pool) break; pool -= hpOf(state, t); addCond(state, t, m.cond); if (m.cond === 'unconscious') addCond(state, t, 'prone'); effectsOf(state, t).push({ key: 'cond', cond: m.cond, rounds: 10, owner: t.id, sleep: m.cond === 'unconscious' }); ev.push({ kind: 'combat', text: `${nameOf(state, t)} is ${m.cond}!` }); }
  } else if (m.stabilize) {
    const t = targets[0]; if (!t || t.kind !== 'pc') throw new Error('Choose a dying ally.'); const tc = charOf(state, t); if (tc.hp.cur <= 0 && !tc.dead) { tc.stable = true; tc.deathSaves = { s: 0, f: 0 }; ev.push({ kind: 'combat', text: `${tc.name} is stabilized.` }); }
  } else if (m.cure) {
    const t = targets[0] || me; for (const c of m.cure) removeCond(state, t, c); ev.push({ kind: 'combat', text: `${nameOf(state, t)} is cured.` });
  } else if (m.revive) {
    const t = targets[0]; if (!t || t.kind !== 'pc' || !charOf(state, t).dead) throw new Error('Choose a fallen ally.'); const tc = charOf(state, t); tc.dead = false; tc.hp.cur = 1; tc.conditions = tc.conditions.filter(c => c !== 'unconscious'); tc.deathSaves = { s: 0, f: 0 }; ev.push({ kind: 'combat', text: `✨ ${tc.name} gasps back to life!` });
  } else if (m.teleport) {
    const x = action.x, y = action.y; if (!Number.isInteger(x) || !passable(state, x, y) || occupied(state, x, y, me.id) || dist(me, { x, y }) > m.teleport) throw new Error('Pick an empty square within 30 ft.');
    me.x = x; me.y = y; ev.push({ kind: 'combat', text: `${ch.name} vanishes in silver mist and reappears nearby.` });
  }
  return ev;
}

// ------------------------------------------------------------ NPC AI
function npcAttack(state, att, tgt, a, rng, bonusDmg = 0) {
  const ev = [];
  if (!a) return ev;
  if (a.save) {
    const svr = rollSave(state, tgt, a.save.a, rng, { dmgType: a.t }); let sv = svr.total; const ok = sv >= a.save.dc && !svr.fail;
    const r = rollExpr(a.d, rng); const amt = ok ? (a.save.half ? Math.floor(r.total / 2) : 0) : r.total; const res = damageCombatant(state, tgt, amt, a.t, rng, { attacker: att });
    ev.push({ kind: 'combat', text: `${att.name} uses ${a.n} on ${nameOf(state, tgt)}: ${ok ? (a.save.half ? `saved, ${res.dealt} ${a.t}` : 'saved!') : `${res.dealt} ${a.t}`} (${a.save.a.toUpperCase()} ${sv} vs DC ${a.save.dc}). ${res.notes.join('; ')}`, dmg: { target: tgt.id, amount: res.dealt } });
    return ev;
  }
  const ranged = !!a.rng;
  const atk = attackRoll(state, att, tgt, { toHit: a.b, ranged, melee: !ranged, strMelee: !ranged, weaponKey: (a.n || '').toLowerCase(), label: a.n }, rng);
  if (hasEff(state, att, 'mocked')) { removeEff(state, att, e => e.key === 'mocked'); }
  if (atk.hit && tryShieldReaction(state, tgt, atk, rng)) ev.push({ kind: 'combat', text: `🛡️ ${nameOf(state, tgt)} casts Shield! The ${a.n} glances off (AC ${atk.ac}).` });
  ev.push({ kind: 'roll', actor: att.id, label: `${att.name}: ${a.n} → ${nameOf(state, tgt)}`, d20: atk.r.rolls, kept: atk.r.kept, mod: a.b, total: atk.total, vs: atk.ac, hit: atk.hit, crit: atk.crit, fumble: atk.fumble, mode: atk.r.mode, notes: atk.notes, sides: 20, npc: true });
  if (!atk.hit) {
    ev.push({ kind: 'combat', text: `${att.name}'s ${a.n} misses ${nameOf(state, tgt)}.` });
    // Riposte (Battle Master): melee miss against you → counterattack
    if (!ranged && tgt.kind === 'pc' && att.kind !== 'pc' && !isDown(state, tgt) && !tgt.reactionUsed && !incapacitated(state, tgt)) {
      const tc = charOf(state, tgt);
      if (knowsManeuver(tc, 'riposte') && tc.autoManeuvers?.riposte !== false && tc.autoReactions !== false && diceLeft(tc) > 0 && dist(tgt, att) <= 10) {
        const w = derive(tc).attacks.filter(x => x.equipped && !x.ranged && dist(tgt, att) <= x.reach)[0];
        if (w) { tgt.reactionUsed = true; const sd = spendSuperiority(tc, rng); ev.push({ kind: 'combat', text: `⚔️ ${tc.name} ripostes!` }); const r2 = freeAttack(state, tgt, att, rng, { weapon: w, extraDmg: { amt: sd.value, label: 'Riposte' } }); ev.push(...r2.events); }
      }
    }
    return ev;
  }
  let r = rollExpr(a.d, rng, { crit: atk.crit }); let amt = r.total + bonusDmg;
  if (a.extra) amt += rollExpr(a.extra.replace(/\s*[a-z]+$/i, ''), rng, { crit: atk.crit }).total;
  if ((att.traits || []).includes('martial_advantage') && !att._martialUsed && friendsOf(state, att).some(f => f.id !== att.id && dist(f, tgt) <= 5 && !incapacitated(state, f))) { amt += rollExpr('2d6', rng, { crit: atk.crit }).total; att._martialUsed = true; }
  if ((att.traits || []).includes('sneak_attack_2d6') && !att._sneakUsed && (atk.r.mode === 'adv' || friendsOf(state, att).some(f => dist(f, tgt) <= 5))) { amt += rollExpr('2d6', rng, { crit: atk.crit }).total; att._sneakUsed = true; }
  // Uncanny Dodge (rogue 5+)
  let ud = '';
  if (tgt.kind === 'pc') {
    const tc = charOf(state, tgt);
    if (tc.cls === 'rogue' && tc.level >= 5 && !tgt.reactionUsed && tc.autoReactions !== false && tc.hp.cur > 0) { tgt.reactionUsed = true; amt = Math.floor(amt / 2); ud = ' (Uncanny Dodge halves it)'; }
    // Parry (Battle Master): reduce melee damage by die + DEX
    else if (!ranged && knowsManeuver(tc, 'parry') && tc.autoManeuvers?.parry !== false && tc.autoReactions !== false && !tgt.reactionUsed && diceLeft(tc) > 0 && tc.hp.cur > 0 && !incapacitated(state, tgt) && amt >= 4) {
      tgt.reactionUsed = true; const sd = spendSuperiority(tc, rng); const red = Math.max(0, sd.value + mod(derive(tc).abilities.dex)); amt = Math.max(0, amt - red); ud = ` (Parry reduces it by ${red})`;
    }
  }
  // Interception fighting style: an adjacent ally reduces the damage
  if (sideOf(tgt) === 'party') {
    for (const f of friendsOf(state, tgt)) {
      if (f.kind !== 'pc' || f.reactionUsed || dist(f, tgt) > 5 || incapacitated(state, f) || amt <= 0) continue;
      const fc = charOf(state, f); if (!(fc.fightingStyles || []).includes('interception') || fc.autoReactions === false) continue;
      const eq = equipped(fc); if (!eq.shield && !eq.weapons.length) continue;
      f.reactionUsed = true; const red = rollExpr('1d10', rng).total + derive(fc).pb; amt = Math.max(0, amt - red); ud += ` (${fc.name} intercepts, −${red})`; break;
    }
  }
  const res = damageCombatant(state, tgt, amt, a.t, rng, { crit: atk.crit, attacker: att });
  ev.push({ kind: 'combat', text: `${atk.crit ? '💥 CRITICAL! ' : ''}${att.name}'s ${a.n} ${verb(a.t, rng)} ${nameOf(state, tgt)} for ${res.dealt} ${a.t}${ud}.${res.notes.length ? ' ' + res.notes.join('; ') + '.' : ''}`, dmg: { target: tgt.id, amount: res.dealt, crit: atk.crit } });
  if (!isDown(state, tgt)) {
    if (a.grapple && !condsOf(state, tgt).includes('grappled')) { addCond(state, tgt, 'grappled'); ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is grappled (escape DC ${a.grapple}).` }); }
    if (a.onHit) {
      const oh = a.onHit; const immune = oh.notElf && tgt.kind === 'pc' && charOf(state, tgt).race === 'elf';
      if (!immune) {
        const svr = rollSave(state, tgt, oh.save, rng, { cond: oh.cond, dmgType: oh.dmg ? oh.t : undefined }); const sv = svr.total; const ok = sv >= oh.dc && !svr.fail;
        if (oh.dmg) { const rr = rollExpr(oh.dmg, rng); const res2 = damageCombatant(state, tgt, ok ? (oh.half ? Math.floor(rr.total / 2) : 0) : rr.total, oh.t, rng); ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} ${ok ? 'resists some' : 'is wracked by'} ${oh.t} (${oh.save.toUpperCase()} ${sv} vs DC ${oh.dc}): ${res2.dealt}.`, dmg: { target: tgt.id, amount: res2.dealt } }); }
        if (oh.disease && !ok && tgt.kind === 'pc') { const tc = charOf(state, tgt); if ((raceMech(tc).immune || []).includes('disease')) ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is immune to disease.` }); else if (!(tc.diseases || []).includes(oh.disease)) { tc.diseases = [...(tc.diseases || []), oh.disease]; ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} contracts ${oh.disease}! (CON ${sv} vs DC ${oh.dc})` }); } }
        if (oh.cond && !ok) { addCond(state, tgt, oh.cond); effectsOf(state, tgt).push({ key: 'cond', cond: oh.cond, save: oh.save, dc: oh.dc, repeat: !!oh.repeat, owner: tgt.id }); ev.push({ kind: 'combat', text: `${nameOf(state, tgt)} is ${oh.cond}! (${oh.save.toUpperCase()} ${sv} vs DC ${oh.dc})` }); }
      }
    }
    // Hellish Rebuke auto-reaction
    if (tgt.kind === 'pc' && res.dealt > 0 && !tgt.reactionUsed) {
      const tc = charOf(state, tgt);
      if (tc.autoReactions !== false && castableSpells(tc).leveled.includes('hellish_rebuke') && !isDown(state, tgt) && dist(tgt, att) <= 60) {
        let lvl = tc.race === 'tiefling' && useResource(tc, 'infernal_legacy') ? 2 : spendSlot(tc, 1);
        if (lvl) { tgt.reactionUsed = true; const dc = (spellcasting(tc)?.dc) || 8 + derive(tc).pb + derive(tc).mods.cha; const sv = rng(20) + saveBonusOf(state, att, 'dex'); const rr = rollExpr(`${lvl + 1}d10`, rng); const amt2 = sv >= dc ? Math.floor(rr.total / 2) : rr.total; const r3 = damageCombatant(state, att, amt2, 'fire', rng, { attacker: tgt, magical: true }); ev.push({ kind: 'combat', text: `🔥 ${tc.name} retaliates with Hellish Rebuke: ${r3.dealt} fire to ${att.name}. ${r3.notes.join('; ')}`, dmg: { target: att.id, amount: r3.dealt } }); }
      }
    }
  }
  return ev;
}

function pickTarget(state, c) {
  const foes = foesOf(state, c); if (!foes.length) return null;
  const conscious = foes.filter(f => !(f.kind === 'pc' && charOf(state, f).hp.cur <= 0));
  const pool = conscious.length ? conscious : foes;
  if (condsOf(state, c).includes('charmed')) return null;
  pool.sort((a, b) => (dist(c, a) - dist(c, b)) || (hpOf(state, a) - hpOf(state, b)));
  const adj = pool.filter(f => dist(c, f) <= 5); if (adj.length) return adj.sort((a, b) => hpOf(state, a) - hpOf(state, b))[0];
  return pool[0];
}

function npcTurn(state, c, rng) {
  const ev = []; c._sneakUsed = false; c._martialUsed = false;
  if (incapacitated(state, c)) { ev.push({ kind: 'combat', text: `${c.name} is ${condsOf(state, c).filter(x => ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'].includes(x)).join(', ')} and can't act.` }); return ev; }
  if (condsOf(state, c).includes('prone')) removeCond(state, c, 'prone');
  const frightTurn = effectsOf(state, c).find(e => e.turned);
  let tgt = pickTarget(state, c);
  if (!tgt) { ev.push({ kind: 'combat', text: `${c.name} hesitates.` }); return ev; }
  let moveLeft = condsOf(state, c).includes('grappled') ? 0 : c.speed; if (hasEff(state, c, 'slowed')) moveLeft = Math.max(0, moveLeft - 10);
  const melee = c.atk.filter(a => !a.rng && !a.save); const ranged = c.atk.filter(a => a.rng);
  const reach = Math.max(5, ...melee.map(a => a.r || 5));
  if (frightTurn) {
    // flee away from the party
    const best = reachable(state, c, moveLeft); let far = null, fd = -1;
    for (const k of Object.values(best)) { const dd = Math.min(...foesOf(state, c).map(f => dist(k, f))); if (dd > fd && !occupied(state, k.x, k.y, c.id)) { fd = dd; far = k; } }
    if (far) { c.x = far.x; c.y = far.y; } ev.push({ kind: 'combat', text: `${c.name} flees in terror!` }); return ev;
  }
  const preferRanged = ranged.length && (!melee.length || (dist(c, tgt) > reach && dist(c, tgt) <= ranged[0].rng[1]));
  if (!preferRanged && dist(c, tgt) > reach && moveLeft > 0) {
    const best = reachable(state, c, moveLeft); let dest = null, dd = Infinity;
    for (const k of Object.values(best)) { if (occupied(state, k.x, k.y, c.id)) continue; const dt = dist(k, tgt); const score = dt <= reach ? k.cost : 1000 + dt; if (score < dd) { dd = score; dest = k; } }
    if (dest && (dest.x !== c.x || dest.y !== c.y)) {
      const path = pathTo(best, dest.x, dest.y); let prev = { x: c.x, y: c.y };
      for (const step of path.slice(1)) {
        for (const f of foesOf(state, c)) {
          if (f.kind === 'pc' && !f.reactionUsed && !isDown(state, f) && !incapacitated(state, f) && dist(prev, f) <= 5 && dist(step, f) > 5 && charOf(state, f).autoReactions !== false) {
            const fch = charOf(state, f); const w = derive(fch).attacks.filter(a => !a.ranged && a.equipped).sort((a, b) => averageExpr(b.dmg) - averageExpr(a.dmg))[0];
            if (w) { f.reactionUsed = true; ev.push({ kind: 'combat', text: `${fch.name} takes an opportunity attack!` }); const saveTurn = state.combat.turn; state.combat.turn = { ...saveTurn, id: f.id, actionUsed: false, attacksLeft: 1 }; const res = pcCombatAction(state, f.id, { type: 'attack', weaponId: w.id, target: c.id }, rng); state.combat.turn = saveTurn; if (res.ok) ev.push(...res.events); }
          }
        }
        if (isDown(state, c)) return ev;
        c.x = step.x; c.y = step.y;
        // Brace (Battle Master): attack a creature that moves into your reach
        for (const f of foesOf(state, c)) {
          if (f.kind !== 'pc' || f.reactionUsed || isDown(state, f) || incapacitated(state, f)) continue;
          const fc = charOf(state, f); if (!knowsManeuver(fc, 'brace') || fc.autoManeuvers?.brace === false || fc.autoReactions === false || diceLeft(fc) <= 0) continue;
          const w = derive(fc).attacks.filter(x => x.equipped && !x.ranged)[0]; if (!w) continue;
          if (dist(prev, f) > w.reach && dist(step, f) <= w.reach) { f.reactionUsed = true; const sd = spendSuperiority(fc, rng); ev.push({ kind: 'combat', text: `🛡️ ${fc.name} braces and strikes as ${c.name} closes in!` }); const r = freeAttack(state, f, c, rng, { weapon: w, extraDmg: { amt: sd.value, label: 'Brace' } }); ev.push(...r.events); }
        }
        if (isDown(state, c)) return ev;
        prev = step;
      }
      ev.push({ kind: 'move', actor: c.id, text: `${c.name} advances.`, quiet: true });
    }
  }
  if (isDown(state, c)) return ev;
  const saveAtk = c.atk.find(a => a.save);
  let plan = [];
  if (dist(c, tgt) <= reach && melee.length) {
    if (Array.isArray(c.multi)) plan = c.multi.map(n => c.atk.find(a => a.n === n)).filter(a => a && !a.rng);
    else plan = Array(typeof c.multi === 'number' ? c.multi : 1).fill(null).map(() => melee.sort((a, b) => averageExpr(b.d) - averageExpr(a.d))[0]);
    if (!plan.length) plan = [melee[0]];
  } else if (ranged.length && dist(c, tgt) <= ranged[0].rng[1]) {
    const ra = ranged[0]; plan = Array(Array.isArray(c.multi) ? Math.max(1, c.multi.filter(n => n === ra.n).length) : typeof c.multi === 'number' ? c.multi : 1).fill(ra);
  } else if (saveAtk && dist(c, tgt) <= (saveAtk.rng?.[0] || 60)) plan = [saveAtk];
  if (!plan.length) { ev.push({ kind: 'combat', text: `${c.name} closes in, looking for an opening.` }); return ev; }
  for (const a of plan) {
    if (isDown(state, tgt)) { tgt = pickTarget(state, c); if (!tgt || (dist(c, tgt) > (a.rng ? a.rng[1] : reach))) break; }
    ev.push(...npcAttack(state, c, tgt, a, rng));
    if (isDown(state, c)) break;
  }
  return ev;
}

// AI/DM-driven adjustments
export function addEnemies(state, specs, rng) {
  const ev = []; if (!state.combat) return ev;
  for (const spec of specs.slice(0, 6)) { const count = clamp(spec.count || 1, 1, 6); for (let i = 0; i < count; i++) { const e = makeEnemy({ ...spec, count }, i, rng); const p = freeSpotNear(state, GRID_W - 2, (i * 3 + 2) % GRID_H, e.id); e.x = p.x; e.y = p.y; e.init = rng(20) + e.initBonus; state.combat.combatants[e.id] = e; state.combat.order.push(e.id); ev.push({ kind: 'combat', text: `${e.name} joins the fight!` }); } }
  return ev;
}
export function combatSummary(state) {
  const cb = state.combat; if (!cb) return null;
  return {
    round: cb.round, phase: cb.phase, turn: cb.turn?.id,
    combatants: cb.order.length ? cb.order.map(id => cb.combatants[id]).filter(Boolean).map(c => ({ id: c.id, name: nameOf(state, c), kind: c.kind, hp: hpOf(state, c), maxHp: maxHpOf(state, c), ac: acOf(state, c), conditions: condsOf(state, c), pos: `${c.x},${c.y}`, down: isDown(state, c) }))
      : Object.values(cb.combatants).map(c => ({ id: c.id, name: nameOf(state, c), kind: c.kind })),
  };
}

// Exposed for automated tests only.
export const __test = { npcAttack, rollSave, applyManeuverRider };
