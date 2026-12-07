// Campaign state shape, SQLite schema migrations, and per-player view filtering.
import { MAP_LOCATIONS, initialWorld } from './campaign.js';
import { derive } from '../../frontend/js/rules/engine.js';
import { hpOf, maxHpOf, condsOf, acOf, isDown } from '../../frontend/js/rules/combat.js';

export const STATE_VERSION = 1;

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
    settings: { narration: 'medium', difficulty: 'standard', tone: 'balanced', leveling: 'xp', rules: 'beginner', showDCs: false, combatNarration: true },
    world: initialWorld(), environment: { underwater: false, light: 'bright' },
    locations, quests: [], clues: [], npcs: {}, secrets: [], companions: [], ship: null,
    partyInventory: [], partyCurrency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, shop: null, combat: null,
    pendingRolls: [], pendingActions: [], awaiting: null, suggestions: { p1: [], p2: [] },
    chronicle: '', chronicleUpTo: 0, lastRecapAt: 0, restState: null, personalNotes: { p1: '', p2: '' },
    recentCids: [], dmError: null, started: false, startedAt: null, turnCount: 0,
  };
}

const ENEMY_PUBLIC = c => ({ id: c.id, kind: c.kind, name: c.name, x: c.x, y: c.y, type: c.type, portrait: c.portrait, dead: c.dead, fled: c.fled, init: c.init });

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
   gear: ${items} | gp ${ch.currency.gp}${ch.conditions.length ? ' | CONDITIONS: ' + ch.conditions.join(', ') : ''}${ch.dead ? ' | DEAD' : ''}${ch.hp.cur <= 0 && !ch.dead ? (ch.stable ? ' | 0 HP, stable' : ' | DYING') : ''}${ch.inspiration ? ' | has Inspiration' : ''}${ch.concentration ? ' | concentrating on ' + ch.concentration.name : ''}
   persona: ${[ch.background, ch.alignment, ch.traits, ch.ideals, ch.bonds, ch.flaws].filter(Boolean).join(' / ').slice(0, 380)}
   backstory: ${(ch.backstory || '').slice(0, 300)}`);
  }
  return out.join('\n');
}
