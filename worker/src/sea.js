// Ship, sea-travel and region rules applied by the Worker (DM ops and player actions). Pure state + rng.
import * as S from '../../frontend/js/rules/ships.js';
import { derive, rollExpr, clamp, mod } from '../../frontend/js/rules/engine.js';
import { CONTENT } from './content/index.js';
import { clip } from './util.js';

const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const pcIds = state => Object.keys(state.characters).filter(k => state.characters[k]);
const ev = (text, icon = '⛵', extra = {}) => ({ kind: 'system', icon, text, ...extra });

export function regionOf(state) { return CONTENT.REGIONS?.[state.environment?.region] || null; }

// Officer reference from the DM or a player: 'p1'/'p2', or an NPC { name, mod }.
function officerRef(state, who, m = {}) {
  if (!who && !m.officer_name) return null;
  if (typeof who === 'string' && state.characters[who]) return who;
  const name = clip(m.officer_name || (typeof who === 'string' ? who : who?.name) || 'NPC officer', 40);
  return { name, mod: clamp(Math.round(num(m.officer_mod ?? who?.mod, 2)), -5, 12) };
}

// The DM's 'ship' op. kind: create | damage | repair | repair_full | crew | quality | officer | upgrade | hazard | sea_day | port | wind | mutiny_end | attack | crash | rename.
export function shipOp(state, m, rng) {
  const out = []; const kind = m.kind || (state.ship ? 'update' : 'create');
  if (kind === 'create' || !state.ship) {
    const type = [m.ship_type, m.type, m.key].find(t => S.SHIP_TYPES[t]) || 'keelboat';
    state.ship = S.newShip(type, m.name, { crew: m.crew != null ? num(m.crew) : undefined, quality: m.quality != null ? num(m.quality) : undefined, note: m.note, inPort: m.in_port ?? true, armed: m.armed });
    out.push(ev(`The party now has a ship: ${state.ship.name} (${S.SHIP_TYPES[type].name}).`, '⛵', { big: true }));
    if (kind === 'create') return out;
  }
  const ship = state.ship; const day = state.world?.day || 0;
  switch (kind) {
    case 'rename': if (m.name) ship.name = clip(m.name, 40); break;
    case 'damage': {
      const key = ship.components[m.component] ? m.component : 'hull';
      const r = S.damageComponent(ship, key, Math.max(0, Math.round(num(m.amount, m.dice ? rollExpr(m.dice, rng).total : 0))), m.type || 'bludgeoning');
      out.push(ev(`${ship.name}'s ${S.compDef(ship, key).name.toLowerCase()} ${r.dealt ? `takes ${r.dealt} damage (${ship.components[key].hp}/${S.compMax(ship, key)})` : `shrugs it off (${r.note})`}.${r.destroyed && !r.wrecked ? ' It is destroyed!' : ''}${r.wrecked ? ' THE SHIP IS WRECKED.' : ''}`, r.wrecked ? '💥' : '⛵'));
      break;
    }
    case 'repair': { const r = S.repairDay(state, ship, rng); out.push(ev(r.text, '🔨')); break; }
    case 'repair_full': S.fullRepair(ship); ship.inPort = true; out.push(ev(`${ship.name} is hauled ashore and fully repaired.`, '🔨')); break;
    case 'crew': { const t = S.shipInfo(ship); const amt = Math.round(num(m.amount)); ship.crew = clamp(ship.crew + amt, 0, (t.crew + t.passengers) || 999); out.push(ev(`${amt >= 0 ? amt + ' sailors join' : -amt + ' sailors are lost from'} the crew of ${ship.name} (crew ${ship.crew}/${t.crew}).`)); break; }
    case 'quality': { const amt = clamp(Math.round(num(m.amount)), -5, 5); if (m.days) ship.boosts = [...(ship.boosts || []), { amt, until: day + clamp(num(m.days), 1, 30) - 1 }]; else ship.quality = clamp((ship.quality || 0) + amt, -10, 10); out.push(ev(`Crew quality ${amt >= 0 ? '+' : ''}${amt}${m.days ? ` for ${m.days} day(s)` : ''}${m.reason ? ' — ' + clip(m.reason, 80) : ''} (now ${S.quality(ship, day)}).`)); break; }
    case 'officer': { const role = S.OFFICER_ROLES[m.role] ? m.role : null; if (!role) break; ship.officers[role] = officerRef(state, m.target, m); out.push(ev(`${S.OFFICER_ROLES[role].name}: ${S.officerName(state, ship.officers[role])}.`)); break; }
    case 'upgrade': {
      const up = S.SHIP_UPGRADES[m.key]; if (!up || S.hasUpgrade(ship, m.key)) break;
      const entry = { key: m.key, target: up.slot === 'weapon' ? (ship.components[m.component] ? m.component : '*') : undefined, choice: up.choice?.includes(m.choice) ? m.choice : up.choice?.[0] };
      ship.upgrades.push(entry); if (m.key === 'reinforced_hull') ship.components.hull.hp += S.SHIP_TYPES[ship.type].components.find(c => c.key === 'hull').hp;
      for (const k of Object.keys(ship.components)) ship.components[k].max = S.compMax(ship, k);
      out.push(ev(`Ship upgrade installed: ${up.name}. ${up.desc}`, '✨')); break;
    }
    case 'hazard': {
      const hz = S.HAZARDS[m.hazard] ? m.hazard : null; if (!hz) break;
      const dc = [10, 15, 20, 25].includes(num(m.dc)) ? num(m.dc) : m.hazard === 'whirlpool' ? [5, 10, 15, 20][clamp(num(m.rank, 1), 1, 4) - 1] : 15;
      const r = S.resolveHazard(state, ship, hz, dc, rng);
      out.push(ev(`${S.HAZARDS[hz].name} (DC ${dc}) — ${r.result.replace('_', ' ').toUpperCase()}: ${r.rolls.map(x => x.text).join('; ')}. ${r.effects.join('; ')}.`, hz === 'storm' ? '⛈️' : hz === 'fire' ? '🔥' : hz === 'fog' ? '🌫️' : '⛵', { big: r.result === 'total_failure' }));
      state.lastHazard = { hazard: hz, dc, result: r.result, ongoing: r.ongoing, day };
      break;
    }
    case 'sea_day': {
      const r = S.rollSeaDay(rng); state.lastSeaDay = { ...r, day };
      out.push(ev(`A day at sea: ${r.hazard ? `a ${S.HAZARDS[r.hazard].name.toLowerCase()} (DC ${r.dc}) threatens` : 'no hazard'}; ${r.encounter ? 'an encounter is coming' : 'no encounter'}.`, '🧭', { quiet: !r.hazard && !r.encounter }));
      if (r.hazard && m.auto !== false) { const h = S.resolveHazard(state, ship, r.hazard, r.dc, rng); out.push(ev(`${S.HAZARDS[r.hazard].name} — ${h.result.replace('_', ' ').toUpperCase()}: ${h.rolls.map(x => x.text).join('; ')}. ${h.effects.join('; ')}.`, '⛈️')); state.lastHazard = { hazard: r.hazard, dc: r.dc, result: h.result, ongoing: h.ongoing, day }; }
      break;
    }
    case 'port': ship.inPort = m.value !== false; out.push(ev(ship.inPort ? `${ship.name} is in port.` : `${ship.name} puts out to sea.`, '⚓')); break;
    case 'wind': ship.wind = ['into', 'with', 'normal'].includes(m.value || m.wind) ? (m.value || m.wind) : 'normal'; out.push(ev(`Wind: ${ship.wind === 'into' ? 'sailing into the wind' : ship.wind === 'with' ? 'running with the wind' : 'crosswind'} (speed ${S.shipSpeed(ship)} ft).`, '🌬️', { quiet: true })); break;
    case 'mutiny_end': S.endMutiny(ship, rng); out.push(ev(`The mutiny ends (crew quality now ${ship.quality}).`)); break;
    case 'attack': {
      const key = ship.components[m.component] ? m.component : Object.keys(ship.components).find(k => S.compDef(ship, k)?.attack);
      const r = key && S.shipWeaponAttack(ship, key, clamp(num(m.ac, 15), 5, 30), rng, { advantage: m.advantage === 'advantage' || m.advantage === true, disadvantage: m.advantage === 'disadvantage' });
      if (r) { out.push(ev(r.text + (m.at ? ` (target: ${clip(m.at, 40)})` : ''), '💥')); state.lastShipAttack = r; } break;
    }
    case 'crash': { const r = S.crashShip(ship, m.size || 'Large', rng); out.push(ev(`${ship.name} crashes! CON save ${r.save}: ${r.ok ? 'no damage' : `${r.to} takes ${r.damage.dealt} damage`}. A creature struck makes a DC ${r.creatureDC} DEX save (${r.creatureDamage} bludgeoning, half on success).`, '💥')); break; }
    default: { if (m.name) ship.name = clip(m.name, 40); if (m.note) ship.notes = clip(m.note, 200); }
  }
  return out;
}

// Called whenever game time passes: daily ship upkeep (shore leave, mutiny checks, living vessel regrowth).
export function onDaysPassed(state, days, rng) {
  const out = []; const ship = state.ship; if (!ship?.type || days <= 0) return out;
  for (let i = 0; i < Math.min(days, 30); i++) {
    if (ship.inPort) { if (S.shoreLeaveDay(ship)) out.push(ev(`Shore leave lifts the crew's spirits (quality ${ship.quality}).`, '⚓', { quiet: true })); }
    else if ((ship.quality || 0) < 0 && !ship.mutiny) { const r = S.mutinyCheck(state, ship, rng); if (r) out.push(ev(r.text, r.total <= 0 ? '🏴‍☠️' : '⛵', { big: r.total <= 0 })); }
  }
  if (S.hasUpgrade(ship, 'living_vessel')) for (const k of Object.keys(ship.components)) if (ship.components[k].hp > 0) ship.components[k].hp = S.compMax(ship, k);
  return out;
}

// Player ship actions (any player can act for an assigned role; checks use that character's real modifiers).
export function playerShipAction(state, pid, msg, rng) {
  const ship = state.ship; if (!ship?.type) return { error: 'The party has no ship yet.' };
  const ch = state.characters[pid]; const name = ch?.name || pid;
  switch (msg.op) {
    case 'assign': {
      const role = S.OFFICER_ROLES[msg.role] ? msg.role : null; if (!role) return { error: 'Unknown role.' };
      const who = msg.who === 'none' ? null : msg.who === 'npc' ? officerRef(state, null, { officer_name: msg.name || 'NPC officer', officer_mod: msg.mod }) : state.characters[msg.who] ? msg.who : null;
      if (msg.who && msg.who !== 'none' && !who) return { error: 'Choose a player character or an NPC.' };
      ship.officers[role] = who; return { events: [ev(`${name} assigns ${S.officerName(state, who)} as ${S.OFFICER_ROLES[role].name.toLowerCase()} of ${ship.name}.`, '⛵')] };
    }
    case 'patch': { const r = S.patchHull(state, ship, pid); return r.ok ? { events: [ev(r.text, '🔨')] } : { error: r.text }; }
    case 'repair': {
      if (ship.officers.bosun !== pid) return { error: 'Only the bosun can lead the daily repairs.' };
      if (ship.repairDay === state.world.day) return { error: 'Repairs have already been attempted today.' };
      ship.repairDay = state.world.day; const r = S.repairDay(state, ship, rng); return { events: [ev(r.text, '🔨')] };
    }
    case 'morale': {
      if (ship.officers.first_mate !== pid) return { error: 'Only the first mate can raise morale.' };
      const r = S.raiseMorale(state, ship, rng); return r.roll ? { events: [ev(r.text, '🎶')] } : { error: r.text };
    }
    default: return { error: 'Unknown ship action.' };
  }
}

// ---- regions
export function setRegion(state, region) {
  const key = String(region || '').toLowerCase().replace(/[^a-z_]/g, '');
  const def = CONTENT.REGIONS?.[key]; state.environment.region = def ? key : (key ? key.slice(0, 30) : null);
  if (def?.light) state.environment.light = def.light;
  return def ? [ev(`Region: ${def.name}.`, '🗺️', { quiet: true })] : [];
}

// Before a rest: Hool Marshes insects can ruin it. Returns { blocked, events }.
export function beforeRest(state, kind, rng) {
  const reg = regionOf(state); if (!reg?.restCheck) return { blocked: false, events: [] };
  const best = pcIds(state).map(pid => ({ pid, b: derive(state.characters[pid]).skills[reg.restCheck.skill]?.bonus ?? 0 })).sort((a, b) => b.b - a.b)[0];
  if (!best) return { blocked: false, events: [] };
  const r = rng(20); const total = r + best.b; const ok = total >= reg.restCheck.dc; const nm = state.characters[best.pid].name;
  return { blocked: !ok, events: [ev(`${reg.name}: ${nm} tries to make camp against the ${reg.restCheck.text} — Survival ${r}${best.b >= 0 ? '+' : ''}${best.b} = ${total} vs DC ${reg.restCheck.dc}: ${ok ? 'the rest goes ahead.' : `no benefit from this ${kind} rest.`}`, '🦟')] };
}

// After a long rest: region effects and diseases.
export function afterLongRest(state, rng) {
  const out = []; const reg = regionOf(state);
  for (const pid of pcIds(state)) {
    const ch = state.characters[pid];
    if (reg?.longRestMaxHpLoss) { ch.hpMaxLoss = (ch.hpMaxLoss || 0) + ch.level; const max = derive(ch).hpMax; ch.hp.max = max; ch.hp.cur = Math.min(ch.hp.cur, max); out.push(ev(`${ch.name} breathes the spores: maximum HP −${ch.level} until a long rest outside the Drowned Forest (max ${max}).`, '🍄')); }
    else if (ch.hpMaxLoss) { ch.hpMaxLoss = 0; const max = derive(ch).hpMax; ch.hp.max = max; ch.hp.cur = max; }
    if (reg?.darkDreams && rng(20) === 1) { ch.markedByDreadwood = (state.world?.day || 0) + 1; out.push(ev(`${ch.name} suffers horrible dreams and wakes marked by the forest: Dreadwood creatures have advantage on attacks against them today and know their name.`, '🌑', { big: true })); }
    if ((ch.diseases || []).includes('bluerot')) {
      ch.abilityLoss ||= { con: 0, cha: 0 }; const save = rng(20) + mod(derive(ch).abilities.con);
      if (save >= 12) { if (ch.abilityLoss.con) ch.abilityLoss.con--; if (ch.abilityLoss.cha) ch.abilityLoss.cha--; if (!ch.abilityLoss.con && !ch.abilityLoss.cha) { ch.diseases = ch.diseases.filter(d => d !== 'bluerot'); out.push(ev(`${ch.name} shakes off bluerot (CON save ${save}).`, '💙')); } else out.push(ev(`${ch.name} fights the bluerot (CON save ${save}): regains 1 CON and 1 CHA.`, '💙')); }
      else { const dmg = rollExpr('4d8', rng).total; ch.hp.cur = Math.max(0, ch.hp.cur - dmg); if (ch.hp.cur === 0) ch.noHealUntilCured = 'bluerot'; out.push(ev(`${ch.name}'s bluerot boils burst (CON save ${save}): ${dmg} necrotic damage.${ch.hp.cur === 0 ? ' They cannot regain hit points until cured.' : ''}`, '💙', { big: true })); }
    }
  }
  return out;
}

// New bluerot infections set their ability loss once (1d4 CON and 1d4 CHA, minimum score 3).
export function settleDiseases(state, rng) {
  const out = [];
  for (const pid of pcIds(state)) {
    const ch = state.characters[pid];
    if ((ch.diseases || []).includes('bluerot') && !ch.abilityLoss?.set) { ch.abilityLoss = { con: rng(4), cha: rng(4), set: true }; out.push(ev(`Blue boils rise on ${ch.name}'s skin (bluerot): CON −${ch.abilityLoss.con}, CHA −${ch.abilityLoss.cha}; vulnerable to radiant damage; can breathe underwater. A long rest gives a DC 12 CON save each day.`, '💙')); }
  }
  return out;
}

export function cureDisease(ch, disease) { if (!ch) return false; const had = (ch.diseases || []).includes(disease); ch.diseases = (ch.diseases || []).filter(d => d !== disease); if (disease === 'bluerot') { ch.abilityLoss = null; ch.noHealUntilCured = null; } return had; }
