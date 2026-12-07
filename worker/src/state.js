// Campaign state shape, SQLite schema migrations, and per-player view filtering.
import { MAP_LOCATIONS, initialWorld } from './campaign.js';
import { derive } from '../../frontend/js/rules/engine.js';
import { MANEUVERS } from '../../frontend/js/rules/expansions.js';
import { defaultSources, defaultOptional, normalizeSources, normalizeOptional } from '../../frontend/js/rules/sources.js';
import { hpOf, maxHpOf, condsOf, acOf, isDown } from '../../frontend/js/rules/combat.js';
import { BACKGROUND_RENAMES_V3 } from '../../frontend/js/rules/saltmarsh.js';
import { newShip, SHIP_TYPES } from '../../frontend/js/rules/ships.js';

export const STATE_VERSION = 3;

// Durable Object SQLite schema. Applied in order; current version kept in the meta table.
export const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, actor TEXT, vis TEXT NOT NULL DEFAULT 'all', data TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS log_kind ON log(kind);
   CREATE TABLE IF NOT EXISTS memories (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', importance INTEGER NOT NULL DEFAULT 1);
   CREATE TABLE IF NOT EXISTS reference (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, chunk INTEGER NOT NULL, text TEXT NOT NULL, keywords TEXT NOT NULL DEFAULT '');
   CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, in_tok INTEGER NOT NULL DEFAULT 0, out_tok INTEGER NOT NULL DEFAULT 0, cache_read INTEGER NOT NULL DEFAULT 0, cache_write INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0);`,
];

export function newState({ campaignId, code, hostName }) {
  const locations = {};
  for (const [k, v] of Object.entries(MAP_LOCATIONS)) locations[k] = { ...v, visited: k === 'wicker_goat' || k === 'saltmarsh', notes: [] };
  return {
    version: STATE_VERSION, campaignId, code, createdAt: Date.now(), lastActivity: Date.now(), phase: 'creation',
    players: { p1: { name: String(hostName || 'Player 1').slice(0, 24), tokenHash: null, host: true, ready: false, joinedAt: Date.now() }, p2: null },
    characters: { p1: null, p2: null }, drafts: { p1: null, p2: null }, rolledSets: { p1: null, p2: null },
    settings: { narration: 'medium', difficulty: 'standard', tone: 'balanced', leveling: 'xp', rules: 'beginner', showDCs: false, combatNarration: true, sources: defaultSources(), optional: defaultOptional() },
    world: initialWorld(), environment: { underwater: false, light: 'bright' },
    locations, quests: [], clues: [], npcs: {}, secrets: [], companions: [], ship: null,
    partyInventory: [], partyCurrency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, shop: null, combat: null,
    pendingRolls: [], pendingActions: [], awaiting: null, suggestions: { p1: [], p2: [] },
    chronicle: '', chronicleUpTo: 0, lastRecapAt: 0, restState: null, personalNotes: { p1: '', p2: '' },
    recentCids: [], dmError: null, started: false, startedAt: null, turnCount: 0,
  };
}

const ENEMY_PUBLIC = c => ({ id: c.id, kind: c.kind, name: c.name, x: c.x, y: c.y, type: c.type, portrait: c.portrait, dead: c.dead, fled: c.fled, init: c.init });

// Upgrades older saved campaigns in place (v1.0/v1.1 → v1.2). Safe to run on every load.
export function migrateState(state) {
  if (!state) return state;
  state.settings = state.settings || {};
  state.settings.sources = normalizeSources(state.settings.sources);
  state.settings.optional = normalizeOptional(state.settings.optional);
  for (const ch of Object.values(state.characters || {})) if (ch) { ch.maneuvers ||= []; ch.featSkills ||= []; ch.itemRenames ||= {}; ch.autoManeuvers ||= { riposte: true, parry: true, brace: true }; if (ch.glamourForm == null) ch.glamourForm = ''; if (ch.dmNotes == null) ch.dmNotes = ''; }
  // v3 (1.3): book backgrounds replace the house Fisher/Smuggler (existing characters keep their old version),
  // new map locations, corrected map facts, and the full ship model.
  if ((state.version || 1) < 3) {
    for (const ch of [...Object.values(state.characters || {}), ...Object.values(state.drafts || {})]) if (ch && BACKGROUND_RENAMES_V3[ch.background]) ch.background = BACKGROUND_RENAMES_V3[ch.background];
    if (state.ship && !state.ship.type) state.ship = upgradeLegacyShip(state.ship);
  }
  for (const ch of Object.values(state.characters || {})) if (ch) { ch.bgTools ||= []; ch.bgGear ||= []; if (ch.bgTie === undefined) ch.bgTie = null; if (ch.bgStory == null) ch.bgStory = ''; }
  state.locations ||= {};
  for (const [k, v] of Object.entries(MAP_LOCATIONS)) {
    if (!state.locations[k]) state.locations[k] = { ...v, visited: false, notes: [] };
    else if (['seaton', 'wicker_goat', 'burle', 'town_hall'].includes(k)) Object.assign(state.locations[k], { name: v.name, x: v.x, y: v.y, desc: v.desc });
  }
  state.environment ||= { underwater: false, light: 'bright' };
  state.version = Math.max(state.version || 1, STATE_VERSION);
  return state;
}

// Old ships were a single hull number; map them onto the closest stat block and keep their name, notes and crew names.
export function upgradeLegacyShip(old) {
  const max = +old.maxHp || 100; const type = max <= 60 ? 'rowboat' : max <= 150 ? 'keelboat' : max <= 350 ? 'sailing_ship' : 'warship';
  const ship = newShip(type, old.name, { note: old.note || '' });
  const hullMax = SHIP_TYPES[type].components.find(c => c.key === 'hull').hp;
  ship.components.hull.hp = Math.max(0, Math.round(hullMax * Math.min(1, (+old.hp || 0) / max)));
  ship.legacyCrew = (old.crew || []).slice(0, 20); ship.legacyUpgrades = (old.upgrades || []).slice(0, 20);
  return ship;
}

export function viewFor(state, pid, extra = {}) {
  const v = {
    campaignId: state.campaignId, code: state.code, phase: state.phase, started: state.started, you: pid,
    players: Object.fromEntries(Object.entries(state.players).map(([k, p]) => [k, p ? { name: p.name, host: !!p.host, ready: !!p.ready } : null])),
    characters: {}, draft: state.drafts?.[pid] || null, rolledSet: state.rolledSets?.[pid] || null,
    settings: state.settings, world: state.world, environment: state.environment,
    locations: Object.fromEntries(Object.entries(state.locations).filter(([, l]) => l.discovered).map(([k, l]) => [k, { name: l.name, type: l.type, x: l.x, y: l.y, desc: l.desc, visited: l.visited, notes: l.notes || [], parent: l.parent }])),
    quests: state.quests, clues: state.clues, npcs: Object.fromEntries(Object.entries(state.npcs).filter(([, n]) => n.met !== false).map(([k, n]) => [k, { name: n.name, role: n.role, attitude: n.attitude, status: n.status, location: n.location, notes: (n.notes || []).slice(-6) }])),
    companions: state.companions.map(c => ({ id: c.id, name: c.name, hp: c.hp, maxHp: c.maxHp, ac: c.ac, active: c.active, note: c.note, monster: c.monster })),
    ship: state.ship, partyInventory: state.partyInventory.map(publicItem), partyCurrency: state.partyCurrency, shop: state.shop,
    pendingRolls: state.pendingRolls.filter(r => !r.hidden).map(r => ({ ...r, dc: state.settings.showDCs ? r.dc : undefined })),
    awaiting: state.awaiting, suggestions: state.suggestions?.[pid] || [], restState: state.restState, personalNote: state.personalNotes?.[pid] || '',
    pendingActions: state.pendingActions.filter(a => a.player === pid || a.mode !== 'private').map(a => ({ player: a.player, mode: a.mode, text: a.player === pid ? a.text : '…' })),
    dmError: state.dmError, chronicleAvailable: !!state.chronicle,
    ...extra,
  };
  for (const [k, ch] of Object.entries(state.characters)) {
    if (!ch) { v.characters[k] = null; continue; }
    const c = { ...ch, inventory: ch.inventory.map(publicItem) };
    delete c.trueData;
    if (k !== pid) { delete c.dmNotes; delete c.advancementPlan; } // private to the owning player and the DM
    v.characters[k] = c;
  }
  if (state.combat) {
    const cb = state.combat;
    v.combat = {
      id: cb.id, round: cb.round, phase: cb.phase, order: cb.order, turn: cb.turn, grid: cb.grid, pendingInit: cb.pendingInit || [], scene: cb.scene,
      combatants: Object.fromEntries(Object.values(cb.combatants).map(c => {
        if (c.kind === 'pc') return [c.id, { id: c.id, kind: 'pc', ref: c.ref, name: c.name, x: c.x, y: c.y, init: c.init, reactionUsed: c.reactionUsed }];
        const hp = hpOf(state, c), max = maxHpOf(state, c);
        const base = { ...ENEMY_PUBLIC(c), conditions: condsOf(state, c), effects: (c.effects || []).map(e => e.key === 'cond' ? e.cond : e.key), reactionUsed: c.reactionUsed };
        if (c.kind === 'ally') return [c.id, { ...base, hp, maxHp: max, ac: acOf(state, c) }];
        return [c.id, { ...base, hpPct: Math.round(100 * hp / max), status: isDown(state, c) ? 'down' : hp <= max / 2 ? 'bloodied' : 'healthy' }];
      })),
    };
  }
  return v;
}

export function publicItem(it) {
  if (!it) return it; const out = { ...it };
  if (it.unidentified) { delete out.trueData; out.name = it.name || 'Unidentified item'; }
  return out;
}

// Compact party description for the DM prompt.
export function partyForPrompt(state) {
  const out = [];
  for (const [pid, ch] of Object.entries(state.characters)) {
    if (!ch) continue; const d = derive(ch);
    const slots = d.spell ? (d.spell.pact ? `pact ${d.spell.pact.count - (ch.pactUsed || 0)}/${d.spell.pact.count} (L${d.spell.pact.level})` : d.spell.slots.map((n, i) => `L${i + 1}:${n - (ch.slotsUsed?.[i + 1] || 0)}/${n}`).join(' ')) : '';
    const sk = Object.entries(d.skills).filter(([, s]) => s.prof).map(([k, s]) => `${k}${s.bonus >= 0 ? '+' : ''}${s.bonus}`).join(', ');
    const items = ch.inventory.filter(i => i.equipped || i.magic || i.quest).map(i => i.name || i.key).slice(0, 10).join(', ');
    out.push(`[${pid}] ${ch.name} — ${ch.race}${ch.subrace ? '/' + ch.subrace : ''} ${ch.cls}${ch.subclass ? ' (' + ch.subclass + ')' : ''} L${ch.level} | HP ${ch.hp.cur}/${ch.hp.max}${ch.hp.temp ? ' +' + ch.hp.temp + 'tmp' : ''} AC ${d.ac} Spd ${d.speed} PP ${d.passivePerception} | STR ${d.abilities.str} DEX ${d.abilities.dex} CON ${d.abilities.con} INT ${d.abilities.int} WIS ${d.abilities.wis} CHA ${d.abilities.cha}
   skills: ${sk}${slots ? ' | slots ' + slots : ''}${d.castable.leveled.length ? ' | spells: ' + d.castable.leveled.join(', ') : ''}${d.castable.cantrips.length ? ' | cantrips: ' + d.castable.cantrips.join(', ') : ''}
   ${d.superiority.count ? `superiority ${d.superiorityLeft}/${d.superiority.count} ${d.superiority.die} | maneuvers: ${d.maneuvers.map(k => MANEUVERS[k].name).join(', ')} | ` : ''}${(ch.feats || []).length ? 'feats: ' + ch.feats.join(', ') + ' | ' : ''}size ${d.size}${ch.breath != null && state.environment?.underwater ? ` | breath ${Math.max(0, ch.breath)} rounds` : ''}
   gear: ${items} | gp ${ch.currency.gp}${ch.conditions.length ? ' | CONDITIONS: ' + ch.conditions.join(', ') : ''}${ch.dead ? ' | DEAD' : ''}${ch.hp.cur <= 0 && !ch.dead ? (ch.stable ? ' | 0 HP, stable' : ' | DYING') : ''}${ch.inspiration ? ' | has Inspiration' : ''}${ch.concentration ? ' | concentrating on ' + ch.concentration.name : ''}
   persona: ${[ch.background, ch.alignment, ch.traits, ch.ideals, ch.bonds, ch.flaws].filter(Boolean).join(' / ').slice(0, 380)}
   backstory: ${(ch.backstory || '').slice(0, 300)}`);
  }
  return out.join('\n');
}
