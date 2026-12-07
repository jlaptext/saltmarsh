// Ships and sea travel (Ghosts of Saltmarsh, appendix A — stat numbers and procedures summarized for this engine).
// Deterministic: every roll goes through the injected rng; the Worker owns state, clients only display it.
import { derive, mod, rollExpr, clamp } from './engine.js';

const comp = (key, kind, name, ac, hp, extra = {}) => ({ key, kind, name, ac, hp, ...extra });
const BALLISTA = { b: 6, d: '3d10', t: 'piercing', rng: [120, 480] };
const MANGONEL = { b: 5, d: '5d10', t: 'bludgeoning', rng: [200, 800], min: 60 };
const STD_IMM = { dmgImm: ['poison', 'psychic'], condImm: ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'incapacitated', 'paralyzed', 'petrified', 'poisoned', 'prone', 'stunned', 'unconscious'] };

// actions: [[minCrew, actions], ...] highest match wins; below the lowest threshold the ship can't act.
export const SHIP_TYPES = {
  rowboat: { name: 'Rowboat', size: 'Large', dims: '10 × 5 ft', crew: 2, passengers: 2, cargo: 0.25, mph: 3, perDay: 24, abil: { str: 11, dex: 8, con: 11 }, actions: [[1, 1]],
    components: [comp('hull', 'hull', 'Hull', 11, 50), comp('oars', 'movement', 'Oars (control & movement)', 12, 25, { speed: 15, control: true })] },
  keelboat: { name: 'Keelboat', size: 'Gargantuan', dims: '60 × 20 ft', crew: 3, passengers: 4, cargo: 0.5, mph: 3, perDay: 72, abil: { str: 16, dex: 7, con: 13 }, actions: [[1, 1], [2, 2]],
    components: [comp('hull', 'hull', 'Hull', 15, 100, { threshold: 10 }), comp('helm', 'control', 'Helm', 12, 50), comp('oars', 'movement', 'Oars', 12, 100, { speed: 20, loss: [5, 25] }), comp('sails', 'movement', 'Sails', 12, 100, { speed: 25, into: 15, with: 35, loss: [5, 20] }), comp('ballista', 'weapon', 'Ballista', 15, 50, { attack: BALLISTA, optional: true })] },
  longship: { name: 'Longship', size: 'Gargantuan', dims: '70 × 20 ft', crew: 40, passengers: 100, cargo: 10, mph: 5, perDay: 120, abil: { str: 20, dex: 6, con: 17 }, actions: [[1, 1]], moveOnly: true,
    components: [comp('hull', 'hull', 'Hull', 15, 300, { threshold: 15 }), comp('helm', 'control', 'Helm', 16, 50), comp('oars', 'movement', 'Oars', 12, 100, { speed: 20, loss: [5, 25], needCrew: 20 }), comp('sails', 'movement', 'Sails', 12, 100, { speed: 45, into: 15, with: 60, loss: [10, 25] })] },
  sailing_ship: { name: 'Sailing Ship', size: 'Gargantuan', dims: '100 × 20 ft', crew: 30, passengers: 20, cargo: 100, mph: 5, perDay: 120, abil: { str: 20, dex: 7, con: 17 }, actions: [[3, 1], [10, 2], [20, 3]],
    components: [comp('hull', 'hull', 'Hull', 15, 300, { threshold: 15 }), comp('helm', 'control', 'Helm', 18, 50), comp('sails', 'movement', 'Sails', 12, 100, { speed: 45, into: 15, with: 60, loss: [5, 25] }), comp('ballista', 'weapon', 'Ballista', 15, 50, { attack: BALLISTA }), comp('mangonel', 'weapon', 'Mangonel', 15, 100, { attack: MANGONEL })] },
  galley: { name: 'Galley', size: 'Gargantuan', dims: '130 × 20 ft', crew: 80, passengers: 40, cargo: 150, mph: 4, perDay: 96, abil: { str: 24, dex: 4, con: 20 }, actions: [[3, 1], [20, 2], [40, 3]],
    components: [comp('hull', 'hull', 'Hull', 15, 500, { threshold: 20 }), comp('helm', 'control', 'Helm', 16, 50), comp('oars', 'movement', 'Oars', 12, 100, { speed: 30, loss: [5, 25], needCrew: 40 }), comp('sails', 'movement', 'Sails', 12, 100, { speed: 35, into: 15, with: 50, loss: [10, 25] }),
      ...[1, 2, 3, 4].map(i => comp('ballista_' + i, 'weapon', 'Ballista ' + i, 15, 50, { attack: BALLISTA })), ...[1, 2].map(i => comp('mangonel_' + i, 'weapon', 'Mangonel ' + i, 15, 100, { attack: MANGONEL })), comp('ram', 'weapon', 'Naval Ram', 20, 100, { threshold: 10, ram: true })] },
  warship: { name: 'Warship', size: 'Gargantuan', dims: '100 × 20 ft', crew: 40, passengers: 60, cargo: 200, mph: 4, perDay: 96, abil: { str: 20, dex: 4, con: 20 }, actions: [[3, 1], [10, 2], [20, 3]],
    components: [comp('hull', 'hull', 'Hull', 15, 500, { threshold: 20 }), comp('helm', 'control', 'Helm', 18, 50), comp('oars', 'movement', 'Oars', 12, 100, { speed: 20, loss: [5, 25], needCrew: 20 }), comp('sails', 'movement', 'Sails', 12, 100, { speed: 35, into: 15, with: 50, loss: [10, 25] }),
      ...[1, 2].map(i => comp('ballista_' + i, 'weapon', 'Ballista ' + i, 15, 50, { attack: BALLISTA })), ...[1, 2].map(i => comp('mangonel_' + i, 'weapon', 'Mangonel ' + i, 15, 100, { attack: MANGONEL })), comp('ram', 'weapon', 'Naval Ram', 20, 100, { threshold: 10, ram: true })] },
};
export const SHIP_TYPE_KEYS = Object.keys(SHIP_TYPES);

export const OFFICER_ROLES = {
  captain: { name: 'Captain', tip: 'Issues orders. High INT and CHA; water vehicles, Intimidation, Persuasion. The only role a ship cannot do without.' },
  first_mate: { name: 'First Mate', tip: 'Keeps morale up. High CHA; Intimidation and Persuasion.' },
  bosun: { name: 'Bosun', tip: "Leads repairs. High STR; carpenter's tools and Athletics." },
  quartermaster: { name: 'Quartermaster', tip: "Plots the course. High WIS; navigator's tools and Nature." },
  surgeon: { name: 'Surgeon', tip: 'Tends injuries and illness. High INT; herbalism kit and Medicine.' },
  cook: { name: 'Cook', tip: "Feeds the crew. High CON; brewer's supplies and cook's utensils." },
};

// Officer checks used by hazards: [ability, skill-or-tool]
const CHK = { veh: ['int', 'tool:Vehicles (water)'], intim: ['cha', 'skill:intimidation'], pers: ['cha', 'skill:persuasion'], carp: ['str', "tool:Carpenter's tools"], nature: ['wis', 'skill:nature'], med: ['int', 'skill:medicine'], brew: ['int', "tool:Brewer's supplies"], cook: ['con', "tool:Cook's utensils"] };
export const HAZARDS = {
  crew_conflict: { name: 'Crew conflict', checks: { captain: CHK.intim, first_mate: CHK.intim, cook: CHK.brew }, daily: true },
  fire: { name: 'Fire', checks: { captain: CHK.veh, first_mate: CHK.intim, bosun: CHK.carp, surgeon: CHK.med }, minutes: 5 },
  fog: { name: 'Fog', checks: { captain: CHK.veh, quartermaster: CHK.nature }, daily: true },
  infestation: { name: 'Infestation', checks: { captain: CHK.veh, first_mate: CHK.pers, surgeon: CHK.med, cook: CHK.cook }, daily: true },
  storm: { name: 'Storm', checks: { captain: CHK.veh, first_mate: CHK.intim, bosun: CHK.carp, quartermaster: CHK.nature }, daily: true },
  whirlpool: { name: 'Whirlpool', checks: { captain: CHK.veh, first_mate: CHK.intim, bosun: CHK.carp, quartermaster: CHK.nature }, minutes: 5 },
};
export const HAZARD_DC_NOTES = { crew_conflict: ['minor scuffle', 'brawl or valuable theft', 'large brawl with injuries', 'murder or ship-wide brawl'], fire: ['lantern-sized', 'campfire-sized', 'bonfire, spreading', 'flammable hold ablaze'], fog: ['light', 'moderate', 'heavy', 'very heavy'], infestation: ['minor pests or a cold', 'persistent pests or flu', 'serious pests or spoiled food', 'overwhelming pests or plague'], storm: ['heavy gale', 'strong storm', 'hurricane', 'overwhelming hurricane'], whirlpool: ['rank 1', 'rank 2', 'rank 3', 'rank 4'] };

// Superior ship upgrades (15,000 gp, 1d4 weeks in port). Engine-applied fields: hullMult, conBonus, regen, acBonus, resist, atkBonus, extraDmg, cold.
export const SHIP_UPGRADES = {
  churning_hull: { slot: 'hull', name: 'Churning Hull', desc: 'Water within 10 ft of the ship is difficult terrain for everything else.' },
  death_vessel: { slot: 'hull', name: 'Death Vessel', desc: 'Action: enemies aboard or within 10 ft make a DC 14 WIS save or are frightened of the ship for 1 minute (recharges after 1d4 hours).' },
  frost_locked_hull: { slot: 'hull', name: 'Frost-Locked Hull', desc: 'All components immune to cold, vulnerable to fire; the ship can sail over ice.', cold: true },
  living_vessel: { slot: 'hull', name: 'Living Vessel', desc: '+2 to CON checks and saves; regains 10 hit points every minute while above 0.', conBonus: 2, regen: 10 },
  reinforced_hull: { slot: 'hull', name: 'Reinforced Hull', desc: "Doubles the hull's hit point maximum.", hullMult: 2 },
  vigilant_watch: { slot: 'hull', name: 'Vigilant Watch', desc: 'Invisible creatures aboard or within 120 ft are visible.' },
  clockwork_oars: { slot: 'oars', name: 'Clockwork Oars', desc: 'One crew member can work the oars.' },
  ever_full_sails: { slot: 'sails', name: 'Ever-Full Sails', desc: 'Speed 60 ft regardless of the wind.' },
  defiant_sails: { slot: 'sails', name: 'Defiant Sails', desc: 'While unfurled, ranged weapon attacks against the ship or anyone aboard (from outside it) have disadvantage.' },
  dragon_sails: { slot: 'sails', name: 'Dragon Sails', desc: 'Sails get +3 AC and resistance to one damage type from the dragon scales used.', acBonus: 3, choice: ['acid', 'cold', 'fire', 'lightning'] },
  screaming_sails: { slot: 'sails', name: 'Screaming Sails', desc: 'Captain action: hostile creatures within 300 ft make a DC 14 WIS save or take 4d6 psychic and are frightened 1 minute (recharges after 2d6 hours).' },
  scything_oars: { slot: 'oars', name: 'Scything Oars', desc: 'When rowing, creatures/objects in the water within 10 ft make a DC 10 DEX save or take 2d6 slashing (half on success).' },
  arcane_artillery: { slot: 'weapon', name: 'Arcane Artillery', desc: '+2 to attack and damage; attacks count as magical.', atkBonus: 2 },
  concussive_rounds: { slot: 'weapon', name: 'Concussive Rounds', desc: 'A hull hit slows the target vehicle by 2d10 ft until your next turn.' },
  explosive_rounds: { slot: 'weapon', name: 'Explosive Rounds', desc: 'Hits deal an extra 2d6 fire damage.', extraDmg: '2d6', extraType: 'fire' },
  grasping_rounds: { slot: 'weapon', name: 'Grasping Rounds', desc: 'A hit ship makes a DC 14 STR save or cannot move away from you.' },
  guardian_figurehead: { slot: 'figurehead', name: 'Guardian Figurehead', desc: 'Action: animates as an iron golem for 1 minute (once per 24 hours).' },
  red_dragon_figurehead: { slot: 'figurehead', name: 'Red Dragon Figurehead', desc: 'Action: 60-ft cone, DC 12 DEX save, 6d6 fire (half on success); recharges after 1 minute.' },
  storm_giant_figurehead: { slot: 'figurehead', name: 'Storm Giant Figurehead', desc: 'Action: 60-ft cone, DC 12 CON save, 4d6 thunder and pushed 10 ft (half, no push on success); recharges after 1 minute.' },
  bones_of_endless_toil: { slot: 'misc', name: 'Bones of Endless Toil', desc: 'Humanoids who die aboard may rise as obedient zombie crew (DC 12 WIS save).' },
  smugglers_banner: { slot: 'misc', name: "Smuggler's Banner", desc: 'Shows each viewer a friendly flag. Action: ship and friends aboard teleport up to 3 miles (recharges after 2d6 days).' },
  taskmasters_drums: { slot: 'misc', name: "Taskmaster's Drums", desc: 'Action: the ship gains one extra action for 1 minute (recharges after 2d10 hours).' },
};
export const UPGRADE_COST = 15000;

const ACTIVE_DAYS = (ship, day) => (ship.boosts || []).filter(b => b.until >= day).reduce((s, b) => s + b.amt, 0);

export function newShip(type, name, opts = {}) {
  const t = SHIP_TYPES[type] || SHIP_TYPES.keelboat;
  const components = {};
  for (const c of t.components) { if (c.optional && opts.armed === false) continue; components[c.key] = { hp: c.hp, max: c.hp }; }
  return { type: SHIP_TYPES[type] ? type : 'keelboat', name: String(name || 'Unnamed Ship').slice(0, 40), components, crew: clamp(Math.round(opts.crew ?? t.crew), 0, 500), quality: clamp(Math.round(opts.quality ?? 4), -10, 10), boosts: [],
    officers: { captain: null, first_mate: null, bosun: null, quartermaster: null, surgeon: null, cook: null }, upgrades: [], wind: 'normal', patched: false, morale24h: 0, inPort: !!opts.inPort, mutiny: false, cargo: [], notes: String(opts.note || '').slice(0, 200), log: [] };
}

export function shipInfo(ship) { return SHIP_TYPES[ship?.type] || null; }
export function compDef(ship, key) { return shipInfo(ship)?.components.find(c => c.key === key) || null; }
export function quality(ship, day = 0) { return clamp((ship.quality || 0) + ACTIVE_DAYS(ship, day), -10, 10); }
export function hasUpgrade(ship, key) { return (ship.upgrades || []).some(u => u.key === key); }

export function compMax(ship, key) { const d = compDef(ship, key); if (!d) return 0; return key === 'hull' && hasUpgrade(ship, 'reinforced_hull') ? d.hp * 2 : d.hp; }
export function compAC(ship, key) { const d = compDef(ship, key); if (!d) return 10; return d.ac + (d.kind === 'movement' && key === 'sails' && hasUpgrade(ship, 'dragon_sails') ? 3 : 0); }

// Actions per turn from current crew.
export function shipActions(ship) {
  const t = shipInfo(ship); if (!t) return 0; if (ship.mutiny) return 0; if (!(ship.components.hull?.hp > 0)) return 0;
  let n = 0; for (const [min, a] of t.actions) if (ship.crew >= min) n = a;
  return n;
}

// Current speed (feet/round) of a movement component, after damage, crew and wind.
export function componentSpeed(ship, key, wind = ship.wind) {
  const d = compDef(ship, key); const c = ship.components[key]; if (!d || !c || d.kind !== 'movement' || c.hp <= 0) return 0;
  if (d.needCrew && ship.crew < d.needCrew && !(key === 'oars' && hasUpgrade(ship, 'clockwork_oars'))) return 0;
  let s = d.speed; if (key === 'sails' && hasUpgrade(ship, 'ever_full_sails')) s = 60; else if (key === 'sails' && wind === 'into') s = d.into ?? s; else if (key === 'sails' && wind === 'with') s = d.with ?? s;
  if (d.loss) s -= d.loss[0] * Math.floor((d.hp - c.hp) / d.loss[1]);
  return Math.max(0, s);
}
export function shipSpeed(ship) { return Math.max(0, ...Object.keys(ship.components).map(k => componentSpeed(ship, k))); }
// Travel pace: lose 1 mph (24 miles/day) per 10 ft of lost speed from the best movement component.
export function travelPace(ship) {
  const t = shipInfo(ship); if (!t) return { mph: 0, perDay: 0 };
  const best = Math.max(0, ...t.components.filter(c => c.kind === 'movement').map(c => c.speed));
  const lost = Math.max(0, best - shipSpeed(ship)); const drop = Math.floor(lost / 10);
  const mph = Math.max(0, t.mph - drop); return { mph, perDay: Math.max(0, t.perDay - drop * 24) };
}

// Damage a component; respects damage threshold, immunities and upgrade resistances. Returns { dealt, note, destroyed }.
export function damageComponent(ship, key, amount, type = 'bludgeoning') {
  const d = compDef(ship, key); const c = ship.components[key]; if (!d || !c) return { dealt: 0, note: 'no such component' };
  if (['poison', 'psychic'].includes(type)) return { dealt: 0, note: 'immune' };
  let amt = Math.max(0, Math.round(amount)); let note = '';
  if (hasUpgrade(ship, 'frost_locked_hull')) { if (type === 'cold') return { dealt: 0, note: 'immune (frost-locked)' }; if (type === 'fire') { amt *= 2; note = 'vulnerable (frost-locked)'; } }
  const ds = (ship.upgrades || []).find(u => u.key === 'dragon_sails'); if (key === 'sails' && ds?.choice === type) { amt = Math.floor(amt / 2); note = 'resisted (dragon sails)'; }
  if (d.threshold && amt < d.threshold) return { dealt: 0, note: `below damage threshold ${d.threshold}` };
  const before = c.hp; c.hp = Math.max(0, c.hp - amt);
  return { dealt: before - c.hp, note, destroyed: before > 0 && c.hp === 0, wrecked: key === 'hull' && c.hp === 0 };
}

// --- checks for officers (PCs, or NPC officers with a flat modifier)
function officerMod(state, who, check) {
  if (!who) return null;
  const [abil, what] = check;
  if (typeof who === 'string' && state.characters?.[who]) {
    const ch = state.characters[who]; const d = derive(ch);
    if (what.startsWith('skill:')) return d.skills[what.slice(6)]?.bonus ?? d.mods[abil];
    const tool = what.slice(5).toLowerCase(); const prof = (ch.tools || []).some(t => t.toLowerCase() === tool || (tool.startsWith('vehicles (water)') && /vehicles \(water/.test(t.toLowerCase())));
    return d.mods[abil] + (prof ? d.pb : 0);
  }
  if (typeof who === 'object') return clamp(Math.round(who.mod ?? 2), -5, 15);
  return null;
}
export function officerName(state, who) { return !who ? '—' : typeof who === 'string' ? (state.characters?.[who]?.name || who) : (who.name || 'NPC officer'); }

// Group check: each listed officer rolls (missing officer = automatic failure) plus one crew roll (d20 + quality).
export function groupCheck(state, ship, checks, dc, rng, { disadvantage = false } = {}) {
  const day = state.world?.day || 0; const q = quality(ship, day); const rolls = [];
  const d20 = () => { const a = rng(20); if (!disadvantage) return a; const b = rng(20); return Math.min(a, b); };
  for (const [role, check] of Object.entries(checks)) {
    const who = ship.officers?.[role]; const m = officerMod(state, who, check);
    if (m == null) { rolls.push({ role, who: '—', auto: true, ok: false, text: `${OFFICER_ROLES[role].name}: no one assigned (fails)` }); continue; }
    const r = d20(); const total = r + m; rolls.push({ role, who: officerName(state, who), roll: r, mod: m, total, ok: total >= dc, text: `${OFFICER_ROLES[role].name} ${officerName(state, who)}: ${r}${m >= 0 ? '+' : ''}${m} = ${total}` });
  }
  const cr = d20(); rolls.push({ role: 'crew', who: 'Crew', roll: cr, mod: q, total: cr + q, ok: cr + q >= dc, text: `Crew: ${cr}${q >= 0 ? '+' : ''}${q} = ${cr + q}` });
  const succ = rolls.filter(r => r.ok).length; const n = rolls.length;
  const result = succ === n ? 'total_success' : succ === 0 ? 'total_failure' : succ * 2 >= n ? 'success' : 'failure';
  return { result, rolls, dc, successes: succ, total: n };
}

function addQuality(ship, amt) { ship.quality = clamp((ship.quality || 0) + amt, -10, 10); }
function boost(ship, amt, days, today) { ship.boosts = [...(ship.boosts || []).filter(b => b.until >= today), { amt, until: today + days - 1 }]; }
function randomComponents(ship, n, rng) { const keys = Object.keys(ship.components).filter(k => k !== 'hull'); const out = []; while (out.length < n && keys.length) out.push(keys.splice(rng(keys.length) - 1, 1)[0]); return out; }

// Resolve a hazard with real dice and apply its consequences. Returns { result, rolls, effects[], ongoing }.
export function resolveHazard(state, ship, hazard, dc, rng) {
  const h = HAZARDS[hazard]; if (!h) return null;
  const today = state.world?.day || 0; const dis = ship.storm === 'enchantment';
  const g = groupCheck(state, ship, h.checks, dc, rng, { disadvantage: dis });
  const fx = []; let ongoing = false; const R = g.result;
  const dmgAll = (expr, type) => { for (const k of Object.keys(ship.components)) { const r = damageComponent(ship, k, rollExpr(expr, rng).total, type); if (r.dealt) fx.push(`${compDef(ship, k).name} −${r.dealt}`); } };
  const dmgSome = (expr, type) => { for (const k of ['hull', ...randomComponents(ship, rng(3), rng)]) { const r = damageComponent(ship, k, rollExpr(expr, rng).total, type); fx.push(`${compDef(ship, k).name} ${r.dealt ? '−' + r.dealt : '(' + r.note + ')'}`); } };
  if (hazard === 'crew_conflict' || hazard === 'infestation') {
    if (R === 'total_success') { const d = rng(4); boost(ship, 1, d, today); fx.push(`crew quality +1 for ${d} day(s); the trouble ends`); }
    else if (R === 'success') fx.push('the trouble ends');
    else { addQuality(ship, -1); fx.push('crew quality −1'); ongoing = true; if (R === 'total_failure') { if (hazard === 'crew_conflict') { ship.mutiny = true; fx.push('the crew MUTINIES'); } else { ship.halfSpeedDay = today; fx.push('the ship moves at half speed today'); } } }
  } else if (hazard === 'fire') {
    if (R === 'total_success') fx.push('fire out, only cosmetic damage');
    else if (R === 'success') { dmgSome('6d6', 'fire'); fx.push('fire out'); }
    else { if (R === 'total_failure') { addQuality(ship, -1); fx.push('crew quality −1 (injuries)'); } dmgSome('6d6', 'fire'); fx.push('the fire still burns — roll again'); ongoing = true; }
  } else if (hazard === 'fog') {
    if (R === 'total_success') { const d = rng(3); boost(ship, 1, d, today); fx.push(`no effect on navigation; crew quality +1 for ${d} day(s)`); }
    else if (R === 'success') fx.push('no effect on navigation');
    else { ship.halfSpeedDay = today; fx.push('pace and speed halved today'); if (R === 'total_failure') { ship.offCourse = true; fx.push('the ship drifts in a random direction'); } }
  } else if (hazard === 'storm') {
    if (R === 'total_success') { const d = rng(4); boost(ship, 1, d, today); fx.push(`unscathed; crew quality +1 for ${d} day(s)`); }
    else if (R === 'success') fx.push('the ship rides it out unscathed');
    else if (R === 'failure') { dmgAll('4d10', 'bludgeoning'); addQuality(ship, -1); ship.halfSpeedDay = today; fx.push('crew quality −1; half speed today'); }
    else { dmgAll('10d10', 'bludgeoning'); addQuality(ship, -2); const lost = Math.ceil(ship.crew * 0.1); ship.crew -= lost; ship.offCourse = true; fx.push(`crew quality −2; ${lost} sailors washed overboard; blown off course`); }
  } else if (hazard === 'whirlpool') {
    if (R === 'total_success') fx.push('the ship uses the current: +20 ft speed this turn');
    else if (R === 'success') fx.push('the ship moves normally');
    else { fx.push('pulled toward the vortex and restrained until its next turn'); ongoing = true; if (R === 'total_failure') fx.push('next turn its whirlpool checks have disadvantage'); }
  }
  return { ...g, hazard, effects: fx, ongoing };
}

// Random daily events at sea: hazard on a 20; random encounter on 19–20.
export function rollSeaDay(rng) {
  const hz = rng(20), enc = rng(20);
  let hazard = null, dc = null;
  if (hz === 20) { const t = rng(20); hazard = t <= 3 ? 'crew_conflict' : t <= 6 ? 'fire' : t <= 9 ? 'fog' : t <= 12 ? 'infestation' : 'storm'; const d = rng(20); dc = d <= 9 ? 10 : d <= 17 ? 15 : d <= 19 ? 20 : 25; }
  return { hazard, dc, encounter: enc >= 19 };
}

// Bosun repair at day's end: STR (carpenter's tools) ≥ 15 → each damaged component regains 1d6 + quality (min 1); disabled non-hull parts work again.
export function repairDay(state, ship, rng) {
  const who = ship.officers?.bosun; const m = officerMod(state, who, CHK.carp);
  if (m == null) return { ok: false, text: 'No bosun is assigned to lead repairs.' };
  const r = rng(20); const total = r + m; const q = quality(ship, state.world?.day || 0);
  if (total < 15) return { ok: false, roll: r, mod: m, total, text: `Bosun ${officerName(state, who)} rolls ${r}${m >= 0 ? '+' : ''}${m} = ${total} — repairs fail today.` };
  const fixed = [];
  for (const [k, c] of Object.entries(ship.components)) { const max = compMax(ship, k); if (c.hp < max) { const amt = Math.max(1, rollExpr('1d6', rng).total + q); const before = c.hp; c.hp = Math.min(max, c.hp + amt); fixed.push(`${compDef(ship, k).name} +${c.hp - before}`); } }
  return { ok: true, roll: r, mod: m, total, text: `Bosun ${officerName(state, who)} rolls ${total}: ${fixed.join(', ') || 'nothing needed fixing'}.` };
}

// First mate: once per 24 h, if quality ≤ 3, DC 15 CHA (Persuasion) → +1.
export function raiseMorale(state, ship, rng) {
  const who = ship.officers?.first_mate; const m = officerMod(state, who, CHK.pers);
  if (m == null) return { ok: false, text: 'Assign a first mate first.' };
  const day = state.world?.day || 0; if (ship.morale24h === day) return { ok: false, text: 'The crew has already had a morale boost today.' };
  if ((ship.quality || 0) > 3) return { ok: false, text: 'Crew morale is already good (quality above 3).' };
  ship.morale24h = day; const r = rng(20); const total = r + m;
  if (total >= 15) { addQuality(ship, 1); return { ok: true, roll: r, mod: m, total, text: `First mate ${officerName(state, who)} rallies the crew (${total} vs DC 15): quality +1.` }; }
  return { ok: false, roll: r, mod: m, total, text: `First mate ${officerName(state, who)} tries to lift spirits (${total} vs DC 15) — no change.` };
}

// Daily mutiny check when quality < 0: captain CHA (better of Intimidation/Persuasion) + quality.
export function mutinyCheck(state, ship, rng) {
  if ((ship.quality || 0) >= 0) return null;
  const who = ship.officers?.captain; const a = officerMod(state, who, CHK.intim), b = officerMod(state, who, CHK.pers);
  const m = a == null && b == null ? -5 : Math.max(a ?? -99, b ?? -99); const r = rng(20); const total = r + m + ship.quality;
  if (total <= 0) { ship.mutiny = true; return { total, text: `Captain's check ${total}: the crew mutinies!` }; }
  if (total <= 9) { addQuality(ship, -1); return { total, text: `Captain's check ${total}: grumbling spreads (quality −1).` }; }
  return { total, text: `Captain's check ${total}: the crew stays in line.` };
}
export function endMutiny(ship, rng) { ship.mutiny = false; addQuality(ship, rng(4)); }
// Each day in port with quality ≤ 3: +1.
export function shoreLeaveDay(ship) { if ((ship.quality || 0) <= 3) { addQuality(ship, 1); return true; } return false; }

// Shipwright background: 5 × proficiency bonus hull HP, once until a full repair ashore.
export function patchHull(state, ship, pid) {
  const ch = state.characters?.[pid]; if (!ch) return { ok: false, text: 'No character.' };
  if (ch.background !== 'shipwright') return { ok: false, text: "Only a Shipwright can use I'll Patch It!" };
  if (!(ch.inventory || []).some(i => i.key === 'carpenters_tools' || /carpenter/i.test(i.name || ''))) return { ok: false, text: "You need carpenter's tools." };
  if (ship.patched) return { ok: false, text: 'You have already patched this ship; it must be hauled ashore and fully repaired first.' };
  const d = derive(ch); const amt = 5 * d.pb; const c = ship.components.hull; const before = c.hp; c.hp = Math.min(compMax(ship, 'hull'), c.hp + amt); ship.patched = true;
  return { ok: true, text: `${ch.name} patches the hull: +${c.hp - before} hit points (hull ${c.hp}/${compMax(ship, 'hull')}).` };
}
export function fullRepair(ship) { for (const k of Object.keys(ship.components)) ship.components[k].hp = compMax(ship, k); ship.patched = false; }

// Fire a ship weapon at a target AC (another ship's component or a creature). Returns attack result; damage applied by caller.
export function shipWeaponAttack(ship, key, targetAC, rng, { advantage = false, disadvantage = false } = {}) {
  const d = compDef(ship, key); const c = ship.components[key]; if (!d?.attack || !c || c.hp <= 0) return null;
  const up = (ship.upgrades || []).filter(u => u.target === key || u.target === '*');
  const atkB = d.attack.b + (up.some(u => u.key === 'arcane_artillery') ? 2 : 0);
  const r1 = rng(20), r2 = rng(20); const kept = advantage && !disadvantage ? Math.max(r1, r2) : disadvantage && !advantage ? Math.min(r1, r2) : r1;
  const hit = kept === 20 || (kept !== 1 && kept + atkB >= targetAC);
  let dmg = 0; const parts = [];
  if (hit) { dmg = rollExpr(d.attack.d, rng, { crit: kept === 20 }).total + (up.some(u => u.key === 'arcane_artillery') ? 2 : 0); parts.push(`${dmg} ${d.attack.t}`); if (up.some(u => u.key === 'explosive_rounds')) { const x = rollExpr('2d6', rng).total; parts.push(`${x} fire`); dmg += x; } }
  return { hit, crit: kept === 20, roll: kept, total: kept + atkB, dmg, type: d.attack.t, text: `${d.name}: ${kept}+${atkB} = ${kept + atkB} vs AC ${targetAC} — ${hit ? 'hit, ' + parts.join(' + ') : 'miss'}` };
}

// Ramming / running into something: DC 10 CON save or hull damage by target size; creature hit makes DEX save (DC 10 + STR mod).
export const CRASH_DAMAGE = { Small: '1d6', Medium: '1d10', Large: '4d10', Huge: '8d10', Gargantuan: '16d10' };
export function crashShip(ship, targetSize, rng) {
  const t = shipInfo(ship); const sv = rng(20) + mod(t.abil.con) + (hasUpgrade(ship, 'living_vessel') ? 2 : 0);
  const ram = ship.components.ram?.hp > 0; const out = { save: sv, ok: sv >= 10, creatureDC: 10 + mod(t.abil.str), creatureDamage: CRASH_DAMAGE[t.size] };
  if (!out.ok) { const dmg = rollExpr(CRASH_DAMAGE[targetSize] || '4d10', rng).total; out.damage = damageComponent(ship, ram ? 'ram' : 'hull', dmg, 'bludgeoning'); out.to = ram ? 'ram' : 'hull'; }
  return out;
}

// Ship initiative: d20 + DEX mod + crew quality. Crew passive Perception: 10 + quality.
export function shipInitiative(ship, rng, day = 0) { const t = shipInfo(ship); return rng(20) + mod(t.abil.dex) + quality(ship, day); }
export function crewPassive(ship, day = 0) { return 10 + quality(ship, day); }

// Compact summary for the DM prompt and the party panel.
export function shipSummary(state, ship) {
  if (!ship?.type) return ship ? `${ship.name} (legacy ship record: hull ${ship.hp}/${ship.maxHp})` : '';
  const t = shipInfo(ship); const day = state.world?.day || 0; const pace = travelPace(ship);
  const comps = Object.entries(ship.components).map(([k, c]) => `${compDef(ship, k)?.name} ${c.hp}/${compMax(ship, k)}`).join(', ');
  const off = Object.entries(ship.officers || {}).filter(([, w]) => w).map(([r, w]) => `${OFFICER_ROLES[r].name}: ${officerName(state, w)}`).join(', ') || 'no officers assigned';
  return `${ship.name} (${t.name}) — ${comps}; crew ${ship.crew}/${t.crew} (quality ${quality(ship, day) >= 0 ? '+' : ''}${quality(ship, day)}), ${shipActions(ship)} action(s)/turn, speed ${shipSpeed(ship)} ft, pace ${pace.mph} mph / ${pace.perDay} mi per day; ${off}${ship.upgrades?.length ? '; upgrades: ' + ship.upgrades.map(u => SHIP_UPGRADES[u.key]?.name || u.key).join(', ') : ''}${ship.mutiny ? '; MUTINY in progress' : ''}${ship.patched ? '; hull already patched by a shipwright' : ''}.`;
}
