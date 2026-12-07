// One Durable Object per campaign: authoritative game state, WebSocket hub, AI DM orchestration.
import { DurableObject } from 'cloudflare:workers';
import { cryptoRng, randomToken, sha256, timingSafeEqual, json, today, clip, sleep } from './util.js';
import { MIGRATIONS, newState, viewFor, STATE_VERSION, migrateState } from './state.js';
import { runDM, summarize, recap, characterAssist, formatLogForPrompt, estimateCost, isMock } from './dm.js';
import { applyMutations, awardXp, addItemTo, advanceTime } from './mutations.js';
import { OPENING_SITUATION } from './campaign.js';
import * as E from '../../frontend/js/rules/engine.js';
import * as C from '../../frontend/js/rules/combat.js';
import { SPELLS } from '../../frontend/js/rules/spells.js';
import { ITEMS } from '../../frontend/js/rules/items.js';
import { RACES, SKILL_NAMES, ABILITY_NAMES, XP_LEVELS } from '../../frontend/js/rules/data.js';
import { MANEUVERS } from '../../frontend/js/rules/expansions.js';
import { SOURCES, OPTIONAL_RULES } from '../../frontend/js/rules/sources.js';
import { playerShipAction, settleDiseases, regionOf } from './sea.js';

const rng = cryptoRng;
const DEBOUNCE_MS = 2500;
const PLAYERS = ['p1', 'p2'];
const STOP = new Set('the a an and or of to in on at for with is are was were be i we you he she it they them my our your his her their this that these those from into out up down what who how why where when do does did have has had not no yes'.split(' '));
const words = t => String(t || '').toLowerCase().match(/[a-z][a-z'-]{2,}/g)?.filter(w => !STOP.has(w)) || [];

export class CampaignRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql; this.state = null; this.busy = false; this.busyLabel = ''; this.queue = []; this.rate = new Map(); this.forceActions = false;
    ctx.blockConcurrencyWhile(async () => { this.migrate(); this.load(); });
  }

  // ------------------------------------------------------------ storage
  migrate() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    const row = this.sql.exec("SELECT v FROM kv WHERE k = 'schema'").toArray()[0]; let v = row ? +row.v : 0;
    for (; v < MIGRATIONS.length; v++) this.sql.exec(MIGRATIONS[v]);
    this.sql.exec("INSERT OR REPLACE INTO kv (k, v) VALUES ('schema', ?)", String(v));
  }
  load() { const row = this.sql.exec("SELECT v FROM kv WHERE k = 'state'").toArray()[0]; this.state = row ? migrateState(JSON.parse(row.v)) : null; if (this.state?.pendingActions?.length || this.state?.combat?.phase === 'initiative') this.ctx.storage.setAlarm(Date.now() + 3000); }
  save() { if (!this.state) return; this.state.lastActivity = Date.now(); this.sql.exec("INSERT OR REPLACE INTO kv (k, v) VALUES ('state', ?)", JSON.stringify(this.state)); }
  addLog(kind, data, { actor = null, vis = 'all' } = {}) {
    const ts = Date.now(); const cur = this.sql.exec('INSERT INTO log (ts, kind, actor, vis, data) VALUES (?, ?, ?, ?, ?) RETURNING id', ts, kind, actor, vis, JSON.stringify(data));
    const id = cur.toArray()[0].id; const entry = { id, ts, kind, actor, vis, data };
    this.pendingBroadcast = this.pendingBroadcast || []; this.pendingBroadcast.push(entry); return entry;
  }
  logEvents(events, actor) {
    for (const e of events) {
      if (e.kind === 'roll') this.addLog('roll', e, { actor: e.actor || actor });
      else if (e.kind === 'turn') this.addLog('combat', { text: e.text, turn: e.actor }, { actor: e.actor });
      else if (e.quiet && e.kind === 'move') continue;
      else this.addLog(e.kind === 'combat' ? 'combat' : 'system', e, { actor, vis: e.vis || 'all' });
    }
    if (this.state) for (const e of settleDiseases(this.state, rng)) this.addLog('system', e, { actor });
  }
  recentLog(pid, limit = 80, before = null) {
    const rows = before ? this.sql.exec("SELECT * FROM log WHERE id < ? AND (vis = 'all' OR vis = ?) ORDER BY id DESC LIMIT ?", before, pid, limit).toArray()
      : this.sql.exec("SELECT * FROM log WHERE vis = 'all' OR vis = ? ORDER BY id DESC LIMIT ?", pid, limit).toArray();
    return rows.reverse().map(r => ({ id: r.id, ts: r.ts, kind: r.kind, actor: r.actor, vis: r.vis, data: JSON.parse(r.data) }));
  }

  // ------------------------------------------------------------ HTTP (internal, from the router)
  async fetch(req) {
    const url = new URL(req.url); const path = url.pathname;
    if (path === '/init') return this.init(await req.json());
    if (path === '/join') return this.join(await req.json());
    if (!this.state) return json({ error: 'Campaign not found (it may have been deleted).' }, 404);
    const token = url.searchParams.get('token') || req.headers.get('x-player-token') || '';
    const pid = await this.authenticate(token);
    if (path === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected websocket' }, 426);
      if (!pid) return json({ error: 'Invalid or expired player token.' }, 401);
      const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server); server.serializeAttachment({ pid });
      server.send(JSON.stringify({ t: 'hello', you: pid, log: this.recentLog(pid, 80), state: viewFor(this.state, pid, this.extras()) }));
      this.afterConnect(pid);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (!pid) return json({ error: 'Unauthorized' }, 401);
    if (path === '/export') return this.exportCampaign(pid);
    if (path === '/delete' && req.method === 'POST') {
      if (!this.state.players[pid]?.host) return json({ error: 'Only the host can delete the campaign.' }, 403);
      const code = this.state.code, id = this.state.campaignId;
      for (const ws of this.ctx.getWebSockets()) { try { ws.send(JSON.stringify({ t: 'deleted' })); ws.close(4000, 'deleted'); } catch {} }
      await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.state = null;
      return json({ ok: true, code, campaignId: id });
    }
    return json({ error: 'not found' }, 404);
  }

  async init({ campaignId, code, hostName, backup }) {
    if (this.state) return json({ error: 'Campaign already exists' }, 409);
    const token = randomToken();
    if (backup?.state) {
      this.state = { ...newState({ campaignId, code, hostName }), ...backup.state, campaignId, code };
      this.state.players = { p1: { ...(backup.state.players?.p1 || {}), name: clip(hostName || backup.state.players?.p1?.name || 'Player 1', 24), host: true, tokenHash: await sha256(token) }, p2: backup.state.players?.p2 ? { ...backup.state.players.p2, tokenHash: null, orphaned: true } : null };
      this.state.pendingActions = []; this.state.pendingRolls = []; migrateState(this.state); this.state.version = STATE_VERSION;
      for (const e of (backup.log || []).slice(-3000)) this.sql.exec('INSERT INTO log (ts, kind, actor, vis, data) VALUES (?, ?, ?, ?, ?)', e.ts || Date.now(), e.kind, e.actor || null, e.vis || 'all', JSON.stringify(e.data || {}));
      for (const m of (backup.memories || []).slice(-2000)) this.sql.exec('INSERT INTO memories (ts, kind, text, tags, importance) VALUES (?, ?, ?, ?, ?)', m.ts || Date.now(), m.kind || 'fact', String(m.text).slice(0, 400), m.tags || '', m.importance || 1);
      for (const r of (backup.reference || []).slice(0, 5000)) this.sql.exec('INSERT INTO reference (title, chunk, text, keywords) VALUES (?, ?, ?, ?)', r.title, r.chunk, r.text, r.keywords || '');
      const maxId = this.sql.exec('SELECT MAX(id) AS m FROM log').toArray()[0]?.m || 0; this.state.chronicleUpTo = Math.min(this.state.chronicleUpTo || 0, maxId);
      this.addLog('system', { text: '📦 Campaign restored from backup.', big: true });
    } else {
      this.state = newState({ campaignId, code, hostName });
      this.state.players.p1.tokenHash = await sha256(token);
      this.addLog('system', { text: `🏴‍☠️ ${this.state.players.p1.name} founded the campaign. Room code: ${code}`, big: true });
    }
    this.pendingBroadcast = []; this.save();
    return json({ playerId: 'p1', token, campaignId, code });
  }

  async join({ playerName }) {
    if (!this.state) return json({ error: 'Campaign not found.' }, 404);
    const slot = !this.state.players.p2 ? 'p2' : this.state.players.p2.orphaned ? 'p2' : null;
    if (!slot) return json({ error: 'This campaign already has two players. If you are one of them, use your device transfer link (Settings) — or ask the host to free your seat.' }, 409);
    const token = randomToken(); const prev = this.state.players[slot];
    this.state.players[slot] = { name: clip(playerName || 'Player 2', 24), tokenHash: await sha256(token), host: false, ready: !!prev?.ready, joinedAt: Date.now() };
    this.addLog('system', { text: `⚓ ${this.state.players[slot].name} ${prev ? 'takes the empty seat' : 'joined the campaign'}.`, big: true });
    this.save(); this.broadcast();
    return json({ playerId: slot, token, campaignId: this.state.campaignId, code: this.state.code });
  }

  async authenticate(token) {
    if (!token || !this.state) return null; const h = await sha256(token);
    for (const pid of PLAYERS) { const p = this.state.players[pid]; if (p?.tokenHash && timingSafeEqual(p.tokenHash, h)) return pid; }
    return null;
  }

  exportCampaign(pid) {
    const st = JSON.parse(JSON.stringify(this.state)); for (const p of PLAYERS) if (st.players[p]) delete st.players[p].tokenHash;
    if (!this.state.players[pid]?.host) for (const p of PLAYERS) if (p !== pid && st.characters?.[p]) { delete st.characters[p].dmNotes; delete st.characters[p].advancementPlan; }
    const log = this.sql.exec('SELECT ts, kind, actor, vis, data FROM log ORDER BY id').toArray().map(r => ({ ...r, data: JSON.parse(r.data) }));
    const memories = this.sql.exec('SELECT ts, kind, text, tags, importance FROM memories ORDER BY id').toArray();
    const reference = this.state.players[pid]?.host ? this.sql.exec('SELECT title, chunk, text, keywords FROM reference ORDER BY id').toArray() : [];
    return json({ format: 'saltmarsh-campaign-backup', version: 1, exportedAt: new Date().toISOString(), state: st, log, memories, reference }, 200, { 'content-disposition': `attachment; filename="saltmarsh-${this.state.code}-${today()}.json"` });
  }

  // ------------------------------------------------------------ websockets
  online() { const o = { p1: false, p2: false }; for (const ws of this.ctx.getWebSockets()) { if (ws === this.closingWs || (ws.readyState !== undefined && ws.readyState !== 1)) continue; const a = ws.deserializeAttachment(); if (a?.pid) o[a.pid] = true; } return o; }
  extras() { const u = this.sql.exec('SELECT calls, cost FROM usage WHERE day = ?', today()).toArray()[0] || { calls: 0, cost: 0 }; return { online: this.online(), busy: this.busy, busyLabel: this.busyLabel, usage: { calls: u.calls, cost: Math.round(u.cost * 1000) / 1000, maxCalls: +(this.env.MAX_AI_CALLS_PER_DAY || 200), budget: +(this.env.DAILY_BUDGET_USD || 0.75) }, mockAI: isMock(this.env), hasRefs: !!this.sql.exec('SELECT 1 FROM reference LIMIT 1').toArray().length }; }
  broadcast({ stateToo = true } = {}) {
    const entries = this.pendingBroadcast || []; this.pendingBroadcast = [];
    const ex = this.extras();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === this.closingWs) continue;
      const a = ws.deserializeAttachment(); if (!a?.pid) continue;
      const mine = entries.filter(e => e.vis === 'all' || e.vis === a.pid);
      try { ws.send(JSON.stringify({ t: 'update', log: mine, state: stateToo && this.state ? viewFor(this.state, a.pid, ex) : undefined })); } catch {}
    }
  }
  sendTo(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch {} }
  afterConnect(pid) {
    const st = this.state; this.broadcast();
    if (st.started && !this.busy && Date.now() - (st.lastActivity || 0) > 6 * 3600e3 && Date.now() - (st.lastRecapAt || 0) > 6 * 3600e3 && st.chronicle) { st.lastRecapAt = Date.now(); this.queue.push({ type: 'recap' }); this.pump(); }
  }
  async webSocketClose(ws, code) { this.closingWs = ws; try { ws.close(code === 1005 ? 1000 : code, 'bye'); } catch {} if (this.state) this.broadcast({ stateToo: true }); this.closingWs = null; }
  async webSocketError() { if (this.state) this.broadcast(); }

  rateOk(pid, kind, max, windowMs) {
    const k = pid + ':' + kind; const now = Date.now(); const arr = (this.rate.get(k) || []).filter(t => now - t < windowMs);
    if (arr.length >= max) return false; arr.push(now); this.rate.set(k, arr); return true;
  }

  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment(); const pid = a?.pid; if (!pid || !this.state) return;
    let msg; try { msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
    if (typeof raw === 'string' && raw.length > 200000) return this.sendTo(ws, { t: 'error', msg: 'Message too large.' });
    if (msg.t === 'ping') return this.sendTo(ws, { t: 'pong', ts: Date.now() });
    if (!this.rateOk(pid, 'any', 90, 60000)) return this.sendTo(ws, { t: 'error', msg: 'Slow down a little!' });
    if (msg.cid) { if (this.state.recentCids.includes(msg.cid)) return this.sendTo(ws, { t: 'ack', cid: msg.cid, dup: true }); this.state.recentCids.push(msg.cid); this.state.recentCids = this.state.recentCids.slice(-150); }
    try {
      const res = await this.handle(pid, msg, ws);
      if (msg.cid) this.sendTo(ws, { t: 'ack', cid: msg.cid, ok: res?.ok !== false, error: res?.error });
      if (res?.error) this.sendTo(ws, { t: 'error', msg: res.error });
    } catch (e) {
      console.error('handler error', e?.stack || e);
      this.sendTo(ws, { t: 'error', msg: 'Server error: ' + clip(e.message, 160) });
      if (msg.cid) this.sendTo(ws, { t: 'ack', cid: msg.cid, ok: false, error: e.message });
    }
    this.save(); this.broadcast();
  }

  // ------------------------------------------------------------ message handling
  async handle(pid, msg, ws) {
    const st = this.state; const ch = st.characters[pid]; const host = !!st.players[pid]?.host; const name = ch?.name || st.players[pid]?.name || pid;
    switch (msg.t) {
      case 'history': { this.sendTo(ws, { t: 'history', log: this.recentLog(pid, 60, +msg.before || null) }); return; }
      case 'chat': { const text = clip(String(msg.text || '').trim(), 600); if (!text) return; this.addLog('chat', { text, name: st.players[pid].name }, { actor: pid }); return; }
      case 'draft': { if (JSON.stringify(msg.draft || {}).length > 90000) return { error: 'Draft too large (portrait image too big?)' }; st.drafts[pid] = msg.draft; return; }
      case 'roll_abilities': {
        if (st.rolledSets[pid] && !msg.reroll) return; if (st.rolledSets[pid] && (st.rolledSets[pid].rerolls || 0) >= 1) return { error: 'You already used your one reroll.' };
        const sets = Array.from({ length: 6 }, () => E.abilityRoll4d6(rng)); const prev = st.rolledSets[pid];
        st.rolledSets[pid] = { sets: sets.map(s => s.total), dice: sets.map(s => s.dice), rerolls: prev ? (prev.rerolls || 0) + 1 : 0 };
        this.addLog('roll', { label: `${st.players[pid].name} rolled ability scores (4d6 drop lowest)${prev ? ' — reroll' : ''}`, abilitySets: sets, total: sets.reduce((x, s) => x + s.total, 0), sides: 6 }, { actor: pid });
        return;
      }
      case 'ai_assist': {
        if (!this.rateOk(pid, 'assist', 6, 3600e3)) return { error: 'Character assistant limit reached for this hour.' };
        const r = await this.withAI(() => characterAssist(this.env, String(msg.prompt || 'Surprise me'))); this.sendTo(ws, { t: 'assist', data: r.result }); return;
      }
      case 'save_character': {
        if (ch && st.started && !ch.dead) return { error: 'You already have a character in play.' };
        const rolled = st.rolledSets[pid]?.sets || null;
        const lvl = 1;
        const v = E.validateCharacter({ ...msg.char, playerId: pid, rolledSets: rolled, inventory: [], level: lvl }, { level: lvl, settings: st.settings });
        if (!v.ok) return { error: v.errors.join(' ') };
        const fin = E.finalizeNewCharacter(v.ch); fin.autoReactions = true;
        if (st.started) { const others = Object.values(st.characters).filter(c => c && !c.dead && c.playerId !== pid); const target = Math.max(1, ...others.map(c => c.level)); fin.levelUpPending = target - 1; fin.xp = XP_LEVELS[target - 1] || 0; }
        st.characters[pid] = fin; st.players[pid].ready = false; st.drafts[pid] = null;
        this.addLog('system', { text: `🧙 ${st.players[pid].name} created ${fin.name}, a ${RACES[fin.race].name} ${fin.cls}.`, big: true }, { actor: pid });
        if (st.started) { this.addLog('system', { text: `${fin.name} joins the adventure!${fin.levelUpPending ? ' (Level up to match the party from your sheet.)' : ''}`, big: true }); this.queue.push({ type: 'actions', synthetic: [{ player: pid, mode: 'ooc', text: `(A new character, ${fin.name}, joins the party. Introduce them into the current scene naturally.)` }] }); this.pump(); }
        return;
      }
      case 'ready': { if (!ch) return { error: 'Create your character first.' }; st.players[pid].ready = !!msg.ready; this.addLog('system', { text: `${ch.name} is ${msg.ready ? 'ready' : 'not ready'}.`, quiet: true }, { actor: pid }); return; }
      case 'start': {
        if (st.started) return;
        const joined = PLAYERS.filter(p => st.players[p] && !st.players[p].orphaned);
        if (!joined.every(p => st.characters[p] && st.players[p].ready)) return { error: 'All players must create a character and tap Ready.' };
        if (joined.length < 2 && !msg.solo) return { error: 'Waiting for the second player to join (share the room code). You can also start solo.' };
        st.started = true; st.phase = 'playing'; st.startedAt = Date.now();
        this.addLog('system', { text: '🌊 The adventure begins…', big: true });
        this.queue.push({ type: 'opening' }); this.pump(); return;
      }
      case 'act': {
        if (!st.started) return { error: 'The game has not started yet.' };
        if (!ch) return { error: 'Create a character first.' };
        const mode = ['action', 'say', 'ooc', 'private'].includes(msg.mode) ? msg.mode : 'action';
        const text = clip(String(msg.text || '').trim(), 1200); if (!text) return;
        if (!this.rateOk(pid, 'act', 12, 60000)) return { error: 'Too many actions per minute — give the DM a moment.' };
        this.addLog('player', { text, mode, name: ch.name }, { actor: pid, vis: mode === 'private' ? pid : 'all' });
        if (st.combat && st.combat.phase === 'active') {
          if (mode === 'say') return;
          if (mode === 'action' && st.combat.turn?.id !== pid) return { error: 'Wait for your turn to act (you can still Say something or Ask the DM).' };
          if (mode === 'action' && this.busy) return { error: 'The DM is still resolving the last action.' };
          st.pendingActions.push({ id: E.uid('a'), player: pid, mode, text, ts: Date.now() }); this.forceActions = true; this.pump(); return;
        }
        st.pendingActions.push({ id: E.uid('a'), player: pid, mode, text, ts: Date.now() });
        if (mode === 'ooc' || mode === 'private') this.forceActions = true;
        this.scheduleActions(); return;
      }
      case 'proceed': { // force processing / auto-roll for an absent player / retry after DM error
        if (st.combat?.phase === 'initiative') { this.logEvents(C.beginCombat(st, rng)); this.afterCombatEvents(); return; }
        for (const r of [...st.pendingRolls]) if (r.player !== pid) this.resolveRoll(r.player, r.id, {}, true);
        st.dmError = null; this.forceActions = true; this.pump(); return;
      }
      case 'roll': { const r = this.resolveRoll(pid, msg.id, msg); if (r?.error) return r; this.pump(); return; }
      case 'free_roll': {
        const expr = String(msg.expr || '1d20').replace(/\s/g, '').slice(0, 30); if (!E.isDiceExpr(expr)) return { error: 'Use dice like 2d6+3' };
        const r = E.rollExpr(expr, rng, { allowNegative: true }); this.addLog('roll', { label: clip(msg.label || `Free roll ${expr}`, 60), expr, dice: r.dice, total: r.total, sides: r.dice[0]?.sides || 20, free: true }, { actor: pid }); return;
      }
      case 'combat': return this.combatAction(pid, msg.action || {});
      case 'init_roll': { const r = C.rollInitiative(st, pid, rng, { ambush: !!msg.ambush }); if (!r.ok) return { error: r.error }; this.logEvents(r.events, pid); if (!st.combat.pendingInit.length) { this.logEvents(C.beginCombat(st, rng)); this.afterCombatEvents(); } return; }
      case 'inv': return this.inventoryOp(pid, msg);
      case 'shop': return this.shopOp(pid, msg);
      case 'gold': { // transfer coins: to 'party' or other pid
        const amt = Math.max(0, Math.floor(+msg.gp || 0)); if (!amt || !ch) return;
        const from = msg.fromParty ? st.partyCurrency : ch.currency; const to = msg.fromParty ? ch.currency : msg.to === 'party' ? st.partyCurrency : st.characters[msg.to]?.currency;
        if (!to || !E.spendGp(from, amt)) return { error: 'Not enough gold.' }; to.gp = (to.gp || 0) + amt;
        this.addLog('system', { text: `🪙 ${ch.name} ${msg.fromParty ? 'takes' : 'gives'} ${amt} gp ${msg.fromParty ? 'from party funds' : msg.to === 'party' ? 'to party funds' : 'to ' + st.characters[msg.to].name}.` }, { actor: pid }); return;
      }
      case 'prepare': { if (!ch) return; if (st.combat) return { error: 'You can\'t change prepared spells mid-combat.' }; if (!E.setPrepared(ch, Array.isArray(msg.list) ? msg.list : [])) return { error: 'Your class doesn\'t prepare spells.' }; this.addLog('system', { text: `${ch.name} prepares spells.`, quiet: true }, { actor: pid, vis: pid }); return; }
      case 'cast': return this.castOutOfCombat(pid, msg);
      case 'feature': return this.featureOutOfCombat(pid, msg);
      case 'hit_die': {
        if (!ch) return; if (!st.restState || st.restState.until < Date.now()) return { error: 'You can only spend Hit Dice during a short rest (ask the DM to rest).' };
        const r = E.spendHitDie(ch, rng); if (!r) return { error: 'No Hit Dice left (or you need to be stable/conscious).' };
        if (regionOf(st)?.hitDieHalf) { const lose = Math.floor(r.heal / 2); ch.hp.cur = Math.max(0, ch.hp.cur - lose); r.heal -= lose; }
        this.addLog('roll', { label: `${ch.name} spends a Hit Die`, dice: r.roll.dice, total: r.heal, sides: r.roll.dice[0].sides, heal: r.heal }, { actor: pid }); return;
      }
      case 'ship': { const r = playerShipAction(st, pid, msg, rng); if (r.error) return { error: r.error }; this.logEvents(r.events, pid); return; }
      case 'levelup': { if (!ch || !(ch.levelUpPending > 0)) return { error: 'No level-up available.' }; if (st.combat) return { error: 'Level up after combat.' }; const r = E.applyLevelUp(ch, msg.choices || {}, rng, st.settings); if (!r.ok) return { error: r.error }; this.addLog('system', { text: `🎉 ${ch.name} is now level ${ch.level}! ${r.log.join(' • ')}`, big: true }, { actor: pid }); return; }
      case 'inspiration_toggle': { if (!ch) return; if (typeof msg.autoReactions === 'boolean') ch.autoReactions = msg.autoReactions; if (msg.autoManeuvers && typeof msg.autoManeuvers === 'object') for (const k of ['riposte', 'parry', 'brace']) if (typeof msg.autoManeuvers[k] === 'boolean') ch.autoManeuvers = { ...(ch.autoManeuvers || {}), [k]: msg.autoManeuvers[k] }; return; }
      case 'note': { st.personalNotes[pid] = clip(String(msg.text || ''), 8000); return; }
      case 'settings': {
        const s = st.settings; const allowed = { narration: ['short', 'medium', 'long'], difficulty: ['story', 'standard', 'hard'], tone: ['lighthearted', 'balanced', 'grim'], leveling: ['xp', 'milestone'], rules: ['beginner', 'traditional'] };
        const changed = [];
        for (const [k, opts] of Object.entries(allowed)) if (msg.settings?.[k] && opts.includes(msg.settings[k]) && s[k] !== msg.settings[k]) { s[k] = msg.settings[k]; changed.push(`${k}: ${s[k]}`); }
        for (const k of ['showDCs', 'combatNarration']) if (typeof msg.settings?.[k] === 'boolean' && s[k] !== msg.settings[k]) { s[k] = msg.settings[k]; changed.push(`${k}: ${s[k] ? 'on' : 'off'}`); }
        if (msg.settings?.sources || msg.settings?.optional) {
          if (!host) return { error: 'Only the host can change sourcebooks and optional rules.' };
          for (const [k, v] of Object.entries(msg.settings.sources || {})) if (k in s.sources && k !== 'srd' && typeof v === 'boolean' && s.sources[k] !== v) { s.sources[k] = v; changed.push(`${SOURCES[k].short} ${v ? 'on' : 'off'}`); }
          for (const [k, v] of Object.entries(msg.settings.optional || {})) if (k in s.optional && typeof v === 'boolean' && s.optional[k] !== v) { s.optional[k] = v; changed.push(`${OPTIONAL_RULES[k].name} ${v ? 'on' : 'off'}`); }
        }
        if (changed.length) this.addLog('system', { text: `⚙️ ${name} changed settings — ${changed.join(', ')}` }, { actor: pid }); return;
      }
      case 'ref_add': {
        if (!host) return { error: 'Only the host can add campaign reference material.' };
        const title = clip(String(msg.title || 'Notes').trim(), 80); const text = String(msg.text || '').slice(0, 400000); if (text.length < 20) return { error: 'Paste some text first.' };
        const chunks = []; const paras = text.split(/\n\s*\n/); let cur = '';
        for (const p of paras) { if ((cur + '\n\n' + p).length > 1400 && cur) { chunks.push(cur); cur = p; } else cur = cur ? cur + '\n\n' + p : p; while (cur.length > 1800) { chunks.push(cur.slice(0, 1400)); cur = cur.slice(1400); } }
        if (cur.trim()) chunks.push(cur);
        chunks.forEach((c, i) => this.sql.exec('INSERT INTO reference (title, chunk, text, keywords) VALUES (?, ?, ?, ?)', title, i, c, [...new Set(words(c))].join(' ')));
        this.sendTo(ws, { t: 'refs', list: this.refList() }); this.addLog('system', { text: `📚 The host added private campaign reference notes (“${title}”, ${chunks.length} sections). The DM will consult them.` }); return;
      }
      case 'ref_list': { if (!host) return; this.sendTo(ws, { t: 'refs', list: this.refList() }); return; }
      case 'ref_del': { if (!host) return; this.sql.exec('DELETE FROM reference WHERE title = ?', String(msg.title || '')); this.sendTo(ws, { t: 'refs', list: this.refList() }); return; }
      case 'recap': { if (!st.started) return; if (!this.rateOk(pid, 'recap', 3, 3600e3)) return { error: 'Recap limit reached for now.' }; this.queue.push({ type: 'recap' }); this.pump(); return; }
      case 'free_seat': { if (!host) return { error: 'Only the host can free a seat.' }; if (st.players.p2) { st.players.p2.tokenHash = null; st.players.p2.orphaned = true; for (const w of this.ctx.getWebSockets()) { if (w.deserializeAttachment()?.pid === 'p2') { try { w.close(4001, 'seat freed'); } catch {} } } this.addLog('system', { text: 'The host freed seat 2. Join with the room code to take it (the character is kept).' }); } return; }
      default: return { error: 'Unknown message' };
    }
  }
  refList() { return this.sql.exec('SELECT title, COUNT(*) AS chunks, SUM(LENGTH(text)) AS size FROM reference GROUP BY title').toArray(); }

  scheduleActions() { const first = this.state.pendingActions[0]; if (!first) return; const at = Math.max(Date.now() + 200, first.ts + DEBOUNCE_MS); this.ctx.storage.setAlarm(at); }
  async alarm() {
    const st = this.state; if (!st) return;
    if (st.combat?.phase === 'initiative' && Date.now() - st.combat.startedAt > 45000) { this.logEvents(C.beginCombat(st, rng)); this.afterCombatEvents(); this.save(); this.broadcast(); }
    await this.pump();
    if (st.pendingActions.length && !this.busy) this.ctx.storage.setAlarm(Date.now() + 5000);
    if (st.combat?.phase === 'initiative') this.ctx.storage.setAlarm(st.combat.startedAt + 46000);
  }

  // ------------------------------------------------------------ rolls requested by the DM
  resolveRoll(pid, id, opts = {}, auto = false) {
    const st = this.state; const req = st.pendingRolls.find(r => r.id === id && r.player === pid); if (!req) return { error: 'That roll is no longer pending.' };
    const ch = st.characters[pid]; if (!ch) return { error: 'No character.' };
    const d = E.derive(ch); let mod = 0; let label = req.reason; let adv = req.advantage === 'advantage', dis = req.advantage === 'disadvantage'; const notes = [];
    const reason = String(req.reason || '').toLowerCase();
    if (req.type === 'skill' && d.skills[req.skill]) { mod = d.skills[req.skill].bonus; label = `${SKILL_NAMES[req.skill]} check`; }
    else if (req.type === 'ability' && d.abilities[req.ability]) { mod = E.checkBonus(ch, { ability: req.ability }); label = `${ABILITY_NAMES[req.ability]} check`; }
    else if (req.type === 'save' && d.saves[req.ability]) {
      mod = d.saves[req.ability].bonus; label = `${ABILITY_NAMES[req.ability]} saving throw`;
      const other = Object.values(st.characters).find(c => c && c.playerId !== pid); if (other && !st.world.partySplit && !(ch.cls === 'paladin' && ch.level >= 6)) mod += E.paladinAura(other);
      if (E.hasEffect(ch, 'bless')) { const b = rng(4); mod += b; notes.push(`bless +${b}`); }
      if (req.ability === 'dex' && ch.cls === 'barbarian' && ch.level >= 2) adv = true;
      if (E.racialSaveAdvantage(ch, { reason })) adv = true;
      if (ch.race === 'gnome' && ['int', 'wis', 'cha'].includes(req.ability) && /magic|spell|charm|illusion|enchant/.test(reason)) adv = true;
      if (ch.race === 'halfling' && /fear|fright/.test(reason)) adv = true;
      if (['elf', 'half_elf'].includes(ch.race) && /charm/.test(reason)) adv = true;
      if ((ch.exhaustion || 0) >= 3) dis = true;
    } else if (req.type === 'attack') { const w = d.attacks.filter(x => x.equipped).sort((x, y) => y.toHit - x.toHit)[0] || d.attacks[0]; mod = w.toHit; label = `Attack (${w.name})`; req.weapon = w; }
    else if (req.type === 'custom' && req.dice && E.isDiceExpr(req.dice)) {
      const r = E.rollExpr(req.dice, rng, { allowNegative: true }); st.pendingRolls = st.pendingRolls.filter(x => x !== req);
      const res = { id, player: pid, label: req.reason, total: r.total, dice: r.dice, sides: r.dice[0]?.sides || 6, reason: req.reason };
      this.addLog('roll', { ...res, auto }, { actor: pid }); st.rollBuffer = [...(st.rollBuffer || []), res]; return res;
    } else { mod = d.skills.perception.bonus; label = req.reason || 'Check'; }
    if (req.type !== 'save' && req.type !== 'attack' && ((ch.exhaustion || 0) >= 1 || ch.conditions.includes('poisoned'))) dis = true;
    if (req.type === 'attack' && (ch.conditions.includes('poisoned') || (ch.exhaustion || 0) >= 3)) dis = true;
    if (E.hasEffect(ch, 'raging') && (req.ability === 'str' || (req.skill && ['athletics'].includes(req.skill)))) adv = true;
    if (opts.useInspiration && ch.inspiration) { ch.inspiration = false; adv = true; notes.push('Inspiration'); }
    const reliable = req.type === 'skill' && ch.cls === 'rogue' && ch.level >= 11 && d.skills[req.skill]?.prof;
    const r = E.rollD20(rng, { adv, dis, lucky: RACES[ch.race]?.lucky, reliable });
    let bonus = 0; if (opts.useBardic && ch.bardicDie) { bonus = E.rollExpr('1' + ch.bardicDie, rng).total; notes.push(`Bardic ${ch.bardicDie} +${bonus}`); ch.bardicDie = null; }
    if (opts.maneuver && MANEUVERS[opts.maneuver]?.use && ['check', 'initiative'].includes(MANEUVERS[opts.maneuver].use) && req.type === 'skill' && (MANEUVERS[opts.maneuver].skills || []).includes(req.skill) && E.knowsManeuver(ch, opts.maneuver)) {
      const sd = E.spendSuperiority(ch, rng); if (sd) { bonus += sd.value; notes.push(`${MANEUVERS[opts.maneuver].name} +${sd.value}`); }
    }
    const total = r.kept + mod + bonus;
    const res = { id, player: pid, label, reason: req.reason, d20: r.rolls, kept: r.kept, mod: mod + bonus, total, mode: r.mode, sides: 20, crit: r.natural === 20, fumble: r.natural === 1, notes: [...notes, ...r.notes], auto };
    if (req.dc) { res.dc = req.dc; res.success = req.type === 'save' || req.type !== 'attack' ? total >= req.dc : undefined; }
    if (req.type === 'attack' && req.target_ac) { res.dc = req.target_ac; res.success = r.natural !== 1 && (r.natural >= d.critRange || total >= req.target_ac); if (res.success) { const w = req.weapon; const dr = E.rollExpr(`${w.dmg}${w.dmgMod >= 0 ? '+' : ''}${w.dmgMod}`, rng, { crit: r.natural >= d.critRange }); res.damage = dr.total; res.damageType = w.type; res.damageDice = dr.dice; } }
    st.pendingRolls = st.pendingRolls.filter(x => x !== req);
    this.addLog('roll', { ...res, showDC: st.settings.showDCs }, { actor: pid });
    st.rollBuffer = [...(st.rollBuffer || []), res];
    return res;
  }

  // ------------------------------------------------------------ combat
  combatAction(pid, action) {
    const st = this.state; if (!st.combat) return { error: 'No combat right now.' };
    if (this.busy && st.combat.turn?.id === pid && action.type !== 'end_turn') { /* allow deterministic actions while DM narrates aftermath of others */ }
    if (st.combat.phase === 'initiative') return { error: 'Roll initiative first.' };
    const before = st.combat.turn?.id;
    const r = C.pcCombatAction(st, pid, action, rng); if (!r.ok) return { error: r.error };
    this.logEvents(r.events, pid);
    if (r.events.some(e => e.needsDM)) { const sp = SPELLS[action.spell]; const tnames = (action.targets || []).map(id => st.combat?.combatants[id]?.name || id).join(', '); st.pendingActions.push({ id: E.uid('a'), player: pid, mode: 'action', text: `[I cast ${sp?.n || action.spell}${tnames ? ' targeting ' + tnames : ''}. Resolve its effect (slot already spent; my action is used).]`, ts: Date.now() }); this.forceActions = true; }
    this.afterCombatEvents();
    return { ok: true };
  }
  afterCombatEvents() {
    const st = this.state; const cb = st.combat; if (!cb) return;
    if (cb.phase === 'ended') {
      const result = C.finishCombat(st); const victory = result?.victory;
      const pcs = Object.keys(st.characters).filter(k => st.characters[k] && !st.characters[k].dead);
      if (victory && result.xpTotal && st.settings.leveling === 'xp' && pcs.length) { const each = Math.floor(result.xpTotal / pcs.length); const evs = []; for (const p of pcs) awardXp(st, p, each, 'combat', evs); this.logEvents(evs); }
      const allDown = Object.values(st.characters).filter(Boolean).every(c => c.dead || c.hp.cur <= 0);
      this.queue.push(allDown ? { type: 'party_defeated', result } : { type: 'combat_end', result });
      this.pump();
    }
  }

  // ------------------------------------------------------------ inventory & shop
  inventoryOp(pid, msg) {
    const st = this.state; const ch = st.characters[pid]; if (!ch) return { error: 'No character.' };
    const fromParty = msg.from === 'party'; const list = fromParty ? st.partyInventory : ch.inventory;
    const it = list.find(i => i.id === msg.itemId); if (!it) return { error: 'Item not found.' };
    const info = E.itemInfo(it); const inCombat = st.combat?.phase === 'active';
    switch (msg.op) {
      case 'equip': {
        if (fromParty) return { error: 'Take it from the party stash first.' };
        if (inCombat && !(info.kind === 'weapon' && st.combat.turn?.id === pid)) return { error: 'In combat you can only draw weapons, on your turn.' };
        if (info.kind === 'armor' && info.type !== 'shield') ch.inventory.forEach(i => { const x = E.itemInfo(i); if (x.kind === 'armor' && x.type !== 'shield') i.equipped = false; });
        if (info.type === 'shield') ch.inventory.forEach(i => { const x = E.itemInfo(i); if (x.type === 'shield' || (x.kind === 'weapon' && i.equipped && E.hasProp(x, '2'))) i.equipped = false; });
        if (info.kind === 'weapon') {
          const eq = ch.inventory.filter(i => i.equipped && E.itemInfo(i).kind === 'weapon');
          if (E.hasProp(info, '2')) { ch.inventory.forEach(i => { const x = E.itemInfo(i); if ((x.kind === 'weapon' || x.type === 'shield') && i.equipped) i.equipped = false; }); }
          else { const shield = ch.inventory.some(i => i.equipped && E.itemInfo(i).type === 'shield'); const maxW = shield ? 1 : 2; while (eq.length >= maxW) { eq.shift().equipped = false; } eq.forEach(i => { if (E.hasProp(E.itemInfo(i), '2')) i.equipped = false; }); }
        }
        if (!['weapon', 'armor'].includes(info.kind) && !info.magic) return { error: 'That item can\'t be equipped.' };
        it.equipped = true;
        const profs = E.armorProfs(ch); const warn = info.kind === 'armor' && !profs.includes(info.type) ? ' (not proficient: disadvantage on STR/DEX rolls and no spellcasting!)' : '';
        this.addLog('system', { text: `${ch.name} equips ${info.name}.${warn}`, quiet: !warn }, { actor: pid }); return;
      }
      case 'unequip': it.equipped = false; if (it.attuned && !info.attunement) it.attuned = false; return;
      case 'attune': {
        if (inCombat) return { error: 'Attuning takes a short rest.' }; if (!info.attunement) return { error: 'This item does not require attunement.' };
        if (!it.attuned && ch.inventory.filter(i => i.attuned).length >= 3) return { error: 'You can be attuned to at most 3 items.' };
        it.attuned = !it.attuned; this.addLog('system', { text: `${ch.name} ${it.attuned ? 'attunes to' : 'ends attunement with'} ${info.name}.` }, { actor: pid }); return;
      }
      case 'use': {
        if (inCombat) return { error: 'In combat, use items from the combat action bar on your turn.' };
        if (info.use?.heal) { const target = msg.to && st.characters[msg.to] ? st.characters[msg.to] : ch; const r = E.rollExpr(info.use.heal, rng); const h = E.healCharacter(target, r.total); it.qty--; if (it.qty <= 0) list.splice(list.indexOf(it), 1); this.addLog('roll', { label: `${ch.name} uses ${info.name}${target !== ch ? ' on ' + target.name : ''}`, dice: r.dice, total: h, heal: h, sides: r.dice[0]?.sides || 4 }, { actor: pid }); return; }
        st.pendingActions.push({ id: E.uid('a'), player: pid, mode: 'action', text: `[I use my ${info.name}${msg.note ? ': ' + clip(msg.note, 200) : ''}]`, ts: Date.now() }); this.scheduleActions(); return;
      }
      case 'examine': { st.pendingActions.push({ id: E.uid('a'), player: pid, mode: 'action', text: `[I carefully examine the ${info.name} (item id ${it.id}${it.unidentified ? ', unidentified' : ''}). What can I learn about it?]`, ts: Date.now() }); this.forceActions = true; this.pump(); return; }
      case 'give': {
        const to = msg.to === 'party' ? 'party' : st.characters[msg.to] ? msg.to : null; if (!to || to === pid) return { error: 'Give to whom?' };
        if (inCombat) return { error: 'Hand items over after combat (or use a potion on an adjacent ally from the action bar).' };
        const qty = Math.max(1, Math.min(it.qty, Math.floor(+msg.qty || it.qty)));
        const moved = { ...it, id: qty === it.qty ? it.id : E.uid('it'), qty, equipped: false, attuned: false };
        it.qty -= qty; if (it.qty <= 0) list.splice(list.indexOf(it), 1);
        addItemTo(st, to, moved);
        this.addLog('system', { text: `${fromParty ? 'From the party stash, ' + ch.name + ' takes' : ch.name + ' gives'} ${qty > 1 ? qty + '× ' : ''}${info.name}${fromParty ? '' : to === 'party' ? ' to the party stash' : ' to ' + st.characters[to].name}.` }, { actor: pid }); return;
      }
      case 'take': { if (!fromParty) return; const qty = Math.max(1, Math.min(it.qty, Math.floor(+msg.qty || it.qty))); const moved = { ...it, id: qty === it.qty ? it.id : E.uid('it'), qty }; it.qty -= qty; if (it.qty <= 0) list.splice(list.indexOf(it), 1); addItemTo(st, pid, moved); this.addLog('system', { text: `${ch.name} takes ${info.name} from the party stash.` }, { actor: pid }); return; }
      case 'drop': { if (it.quest) return { error: 'Quest items can\'t be dropped.' }; list.splice(list.indexOf(it), 1); this.addLog('system', { text: `${ch.name} discards ${info.name}.` }, { actor: pid }); return; }
      default: return { error: 'Unknown inventory action.' };
    }
  }
  shopOp(pid, msg) {
    const st = this.state; const ch = st.characters[pid]; if (!ch || !st.shop) return { error: 'No shop is open.' };
    if (msg.op === 'buy') {
      const item = st.shop.items.find(i => i.id === msg.id); if (!item) return { error: 'Not for sale.' };
      const qty = Math.max(1, Math.min(20, Math.floor(+msg.qty || 1))); const cost = item.price * qty;
      if (!E.spendGp(ch.currency, cost)) return { error: `You need ${cost} gp.` };
      const it = item.key ? E.makeItem(item.key, qty * (ITEMS[item.key].qtyPer || 1)) : { id: E.uid('it'), name: item.name, desc: item.desc, qty, magic: !!item.magic, cost: item.price };
      addItemTo(st, pid, it); this.addLog('system', { text: `🛒 ${ch.name} buys ${qty > 1 ? qty + '× ' : ''}${item.name} for ${cost} gp.` }, { actor: pid }); return;
    }
    if (msg.op === 'sell') {
      const it = ch.inventory.find(i => i.id === msg.itemId); if (!it) return { error: 'Item not found.' }; if (it.quest) return { error: 'You can\'t sell quest items.' };
      const info = E.itemInfo(it); const unit = (it.cost || info.cost || 0) * (st.shop.buyRate || 0.5); const qty = Math.max(1, Math.min(it.qty, Math.floor(+msg.qty || 1)));
      const per = info.qtyPer ? unit / info.qtyPer : unit; const gpTotal = Math.round(per * qty * 100) / 100;
      it.qty -= qty; if (it.qty <= 0) ch.inventory.splice(ch.inventory.indexOf(it), 1);
      const cp = Math.round(gpTotal * 100); ch.currency.gp += Math.floor(cp / 100); ch.currency.sp += Math.floor((cp % 100) / 10); ch.currency.cp += cp % 10;
      this.addLog('system', { text: `💰 ${ch.name} sells ${qty > 1 ? qty + '× ' : ''}${info.name} for ${gpTotal} gp.` }, { actor: pid }); return;
    }
    return { error: 'Unknown shop action.' };
  }

  castOutOfCombat(pid, msg) {
    const st = this.state; const ch = st.characters[pid]; if (!ch) return; if (st.combat?.phase === 'active') return { error: 'Cast from the combat bar during combat.' };
    const sp = SPELLS[msg.spell]; if (!sp) return { error: 'Unknown spell.' };
    const can = E.castableSpells(ch); if (!(sp.l === 0 ? can.cantrips : can.leveled).includes(msg.spell)) return { error: 'That spell is not prepared/known.' };
    let lvl = 0; const ritual = msg.ritual && sp.ritual; const rres = sp.l > 0 ? E.racialSpellResource(ch, msg.spell) : null; let racialNote = '';
    if (rres && !ritual && msg.useRacial !== false && E.useResource(ch, rres.resource)) { lvl = sp.l; racialNote = ` using ${E.resourcesMax(ch)[rres.resource].name}${rres.note ? ' (' + rres.note + (ch.glamourForm ? ' Form: ' + clip(ch.glamourForm, 80) : '') + ')' : ''}`; }
    else if (rres && !E.spellcasting(ch) && !ritual) return { error: `${E.resourcesMax(ch)[rres.resource].name} is spent until your next long rest.` };
    else if (sp.l > 0 && !ritual) { lvl = E.spendSlot(ch, Math.max(sp.l, +msg.level || sp.l)); if (!lvl) return { error: 'No spell slot of that level left.' }; }
    if (sp.c) ch.concentration = { spell: msg.spell, name: sp.n, long: true };
    const target = st.characters[msg.target] || null;
    if (sp.m?.heal && sp.l > 0) {
      const sc = E.spellcasting(ch); const above = lvl - sp.l; let expr = sp.m.heal; if (sp.m.up && above > 0) expr += '+' + sp.m.up.replace(/^(\d+)d/, (x, n) => `${n * above}d`); expr += '+' + Math.max(0, sc.mod); if (ch.cls === 'cleric' && ch.subclass === 'life') expr += '+' + (2 + lvl);
      const targets = sp.m.targets > 1 ? Object.values(st.characters).filter(Boolean) : [target || ch];
      for (const t of targets) { const r = E.rollExpr(expr, rng); const h = E.healCharacter(t, r.total); this.addLog('roll', { label: `${ch.name} casts ${sp.n} on ${t.name}${lvl ? ` (L${lvl})` : ''}`, dice: r.dice, total: h, heal: h, sides: r.dice[0]?.sides || 8 }, { actor: pid }); }
      return;
    }
    if (sp.m?.temp && sp.m.self) { const r = E.rollExpr(sp.m.temp, rng); ch.hp.temp = Math.max(ch.hp.temp, r.total); this.addLog('system', { text: `✨ ${ch.name} casts ${sp.n} (+${r.total} temp HP).` }, { actor: pid }); return; }
    if (sp.m?.buff === 'mage_armor') { (target || ch).effects.push({ key: 'mage_armor', long: true }); this.addLog('system', { text: `✨ ${ch.name} casts Mage Armor${target && target !== ch ? ' on ' + target.name : ''}.` }, { actor: pid }); return; }
    this.addLog('system', { text: `✨ ${ch.name} casts ${sp.n}${racialNote || (lvl ? ` (level ${lvl} slot)` : ritual ? ' as a ritual' : '')}${target ? ' on ' + target.name : ''}.` }, { actor: pid });
    st.pendingActions.push({ id: E.uid('a'), player: pid, mode: 'action', text: `[I cast ${sp.n}${target ? ' on ' + target.name : ''}${msg.note ? ' — ' + clip(msg.note, 200) : ''}. Slot handled. Resolve the effect.]`, ts: Date.now() });
    this.forceActions = true; this.pump();
  }
  featureOutOfCombat(pid, msg) {
    const st = this.state; const ch = st.characters[pid]; if (!ch) return;
    if (st.combat?.phase === 'active') return { error: 'Use features from the combat bar during combat.' };
    const key = msg.key; const res = E.resourcesMax(ch)[key]; if (!res) return { error: 'You don\'t have that feature.' };
    if (key === 'second_wind') { if (!E.useResource(ch, key)) return { error: 'Already used — recharges on a rest.' }; const r = E.rollExpr(`1d10+${ch.level}`, rng); const h = E.healCharacter(ch, r.total); this.addLog('roll', { label: `${ch.name} uses Second Wind`, dice: r.dice, total: h, heal: h, sides: 10 }, { actor: pid }); return; }
    if (key === 'lay_on_hands') { const t = st.characters[msg.target] || ch; const left = res.max - (ch.resources[key] || 0); const amt = Math.max(1, Math.min(left, Math.floor(+msg.amount || (t.hp.max - t.hp.cur)))); if (left <= 0) return { error: 'Your pool is empty.' }; ch.resources[key] = (ch.resources[key] || 0) + amt; const h = E.healCharacter(t, amt); this.addLog('system', { text: `✋ ${ch.name} lays hands on ${t.name}: +${h} HP.` }, { actor: pid }); return; }
    if (key === 'arcane_recovery' || key === 'natural_recovery') { if (!st.restState) return { error: 'Use this during a short rest.' }; let got;
      if (key === 'arcane_recovery') { if ((ch.resources.arcane_recovery || 0) >= 1) return { error: 'Already used today.' }; got = E.arcaneRecovery(ch); }
      else { if (!E.useResource(ch, key)) return { error: 'Already used today.' }; got = E.recoverSlots(ch, Math.ceil(ch.level / 2)); } this.addLog('system', { text: `${ch.name} recovers spell slots${got.length ? ': ' + got.map(l => 'L' + l).join(', ') : ''}.` }, { actor: pid }); return; }
    if (!E.useResource(ch, key)) return { error: `${res.name} has no uses left.` };
    this.addLog('system', { text: `${ch.name} uses ${res.name}.` }, { actor: pid });
    st.pendingActions.push({ id: E.uid('a'), player: pid, mode: 'action', text: `[I use ${res.name}${msg.note ? ': ' + clip(msg.note, 200) : ''}. Resource already spent; resolve the effect.]`, ts: Date.now() });
    this.forceActions = true; this.pump();
  }

  // ------------------------------------------------------------ DM pipeline
  actionsReady() {
    const st = this.state; const acts = st.pendingActions; if (!acts.length) return false;
    if (this.forceActions) return true;
    if (st.pendingRolls.length) return false;
    const aw = st.awaiting; const now = Date.now();
    if (aw?.mode === 'each' || aw?.mode === 'agree') { const need = (aw.players || []).filter(p => st.characters[p] && this.online()[p]); if (need.every(p => acts.some(a => a.player === p))) return true; return now - acts[0].ts > 4 * 60e3; }
    return now - acts[0].ts >= DEBOUNCE_MS - 50;
  }
  async pump() {
    if (this.busy || !this.state) return;
    const st = this.state; let ev = null;
    if (this.queue.length) ev = this.queue.shift();
    else if ((st.rollBuffer || []).length && !st.pendingRolls.length) { ev = { type: 'roll_results', results: st.rollBuffer }; st.rollBuffer = []; }
    else if (this.actionsReady()) { ev = { type: 'actions', actions: st.pendingActions }; st.pendingActions = []; this.forceActions = false; }
    else { if (st.pendingActions.length) this.scheduleActions(); return; }
    if (ev.type === 'actions' && ev.synthetic) { ev.actions = ev.synthetic; }
    if (ev.type === 'actions' && ev.actions.some(a => a.mode === 'action' || a.mode === 'say')) st.dmError = null;
    this.busy = true; this.busyLabel = ev.type === 'recap' ? 'Recalling your story…' : 'The Dungeon Master is thinking…';
    this.save(); this.broadcast();
    try {
      if (ev.type === 'recap') await this.doRecap();
      else await this.doDM(ev);
    } catch (e) {
      console.error('DM error', e?.stack || e);
      if (ev.type === 'actions' && ev.actions) st.pendingActions = [...ev.actions.filter(a => a.id), ...st.pendingActions];
      if (ev.type === 'roll_results') st.rollBuffer = [...ev.results, ...(st.rollBuffer || [])];
      if (['opening', 'combat_end', 'party_defeated'].includes(ev.type)) this.queue.unshift(ev);
      st.dmError = clip(e.message, 200);
      this.addLog('system', { text: `🕯️ The Dungeon Master pauses (${clip(e.message, 120)}). Tap “Retry” to try again.`, error: true });
    } finally {
      this.busy = false; this.busyLabel = ''; this.save(); this.broadcast();
    }
    if (!st.dmError) { await sleep(10); this.pump(); }
  }

  async budgetOk() {
    const u = this.sql.exec('SELECT calls, cost FROM usage WHERE day = ?', today()).toArray()[0] || { calls: 0, cost: 0 };
    if (u.calls >= +(this.env.MAX_AI_CALLS_PER_DAY || 200)) throw new Error('Daily AI call limit for this campaign reached (MAX_AI_CALLS_PER_DAY)');
    if (u.cost >= +(this.env.DAILY_BUDGET_USD || 0.75)) throw new Error('Daily AI budget for this campaign reached (DAILY_BUDGET_USD)');
    try { const g = await (await this.env.DIRECTORY.get(this.env.DIRECTORY.idFromName('global')).fetch('https://dir/usage')).json(); if (g.calls >= g.maxCalls || g.cost >= g.maxCost) throw new Error('Global daily AI limit reached (GLOBAL_MAX_AI_CALLS_PER_DAY / GLOBAL_DAILY_BUDGET_USD)'); } catch (e) { throw new Error(`Global AI budget check failed: ${e.message}`); }
    return true;
  }
  async withAI(fn) {
    if (this.aiInFlight) throw new Error('The Dungeon Master is already working. Try again.');
    this.aiInFlight = true;
    try {
      await this.budgetOk();
      let r;
      try { r = await fn(); }
      catch (e) { if (e.aiUsage) await this.recordUsage(e.aiUsage, e.aiModel); throw e; }
      await this.recordUsage(r.usage, r.model);
      return r;
    } finally { this.aiInFlight = false; }
  }
  async recordUsage(usage = {}, model = '') {
    const cost = model === 'mock' ? 0 : estimateCost(this.env, usage, model);
    this.sql.exec('INSERT INTO usage (day, calls, in_tok, out_tok, cache_read, cache_write, cost) VALUES (?, 1, ?, ?, ?, ?, ?) ON CONFLICT(day) DO UPDATE SET calls = calls + 1, in_tok = in_tok + excluded.in_tok, out_tok = out_tok + excluded.out_tok, cache_read = cache_read + excluded.cache_read, cache_write = cache_write + excluded.cache_write, cost = cost + excluded.cost',
      today(), usage.input_tokens || 0, usage.output_tokens || 0, usage.cache_read_input_tokens || 0, usage.cache_creation_input_tokens || 0, cost);
    try { const res = await this.env.DIRECTORY.get(this.env.DIRECTORY.idFromName('global')).fetch('https://dir/usage', { method: 'POST', body: JSON.stringify({ calls: 1, cost }) }); if (!res.ok) throw new Error('global usage update rejected'); } catch (e) { console.error('global usage accounting failed', e.message); }
  }

  retrieve(input) {
    const st = this.state;
    const q = new Set([...words(input), ...words(st.world.locationName), ...words(st.world.chapter), ...Object.values(st.npcs).slice(-10).flatMap(n => words(n.name))]);
    const score = (kw) => { let s = 0; for (const w of kw) if (q.has(w)) s++; return s; };
    const mems = this.sql.exec('SELECT id, text, tags, importance FROM memories ORDER BY id DESC LIMIT 400').toArray()
      .map(m => ({ ...m, s: score(words(m.text + ' ' + m.tags)) * m.importance + (m.importance >= 3 ? 1 : 0) })).filter(m => m.s > 0).sort((a, b) => b.s - a.s).slice(0, 6);
    const refs = this.sql.exec('SELECT title, chunk, text, keywords FROM reference LIMIT 4000').toArray()
      .map(r => ({ ...r, s: score(r.keywords.split(' ')) })).filter(r => r.s > 1).sort((a, b) => b.s - a.s).slice(0, 3).map(r => ({ title: r.title, text: clip(r.text, 1100) }));
    return { memories: mems, refs };
  }

  describeEvent(ev) {
    const st = this.state; const nm = p => st.characters[p]?.name || p;
    switch (ev.type) {
      case 'opening': return `START OF CAMPAIGN. ${OPENING_SITUATION}`;
      case 'actions': return ev.actions.map(a => `${nm(a.player)} [${a.player}] (${a.mode === 'say' ? 'says in character' : a.mode === 'ooc' ? 'OUT-OF-CHARACTER question to DM' : a.mode === 'private' ? 'PRIVATE action/message to DM — reply only via private_narration' : 'action'}): ${a.text}`).join('\n') + (st.combat?.phase === 'active' ? `\n(It is ${nm(st.combat.turn?.id)}'s turn in combat. Resolve this unusual action, then set combat_cost.)` : '');
      case 'roll_results': return 'ROLL RESULTS (narrate the outcomes now):\n' + ev.results.map(r => `- ${nm(r.player)}: ${r.label}${r.reason && r.reason !== r.label ? ' (' + r.reason + ')' : ''} = ${r.total}${r.dc ? ` vs DC ${r.dc} → ${r.success ? 'SUCCESS' : 'FAILURE'}` : ''}${r.crit ? ' (natural 20)' : r.fumble ? ' (natural 1)' : ''}${r.damage != null ? `; damage ${r.damage} ${r.damageType} (apply with a damage mutation to the target)` : ''}${r.auto ? ' [auto-rolled]' : ''}`).join('\n');
      case 'dm_roll_results': return 'YOUR HIDDEN ROLL RESULTS (do not reveal numbers; narrate consequences):\n' + ev.results.map(r => `- ${r.label}: ${r.total}${r.dc ? ` vs DC ${r.dc} → ${r.total >= r.dc ? 'success' : 'failure'}` : ''}`).join('\n');
      case 'combat_end': return `COMBAT ENDED: ${JSON.stringify(ev.result)}. Narrate the aftermath briefly (2–4 sentences), describe what can be looted (use give_item/currency for loot actually found), and update quests/NPCs. XP was already awarded by the engine if in XP mode.`;
      case 'party_defeated': return `THE PARTY HAS BEEN DEFEATED in combat (${JSON.stringify(ev.result)}). Characters at 0 HP who are not dead are unconscious. Decide a fair, story-rich consequence (captured, robbed, rescued, left for dead) rather than ending the campaign. Heal them to at least 1 HP with mutations if they wake.`;
      default: return '';
    }
  }

  async doDM(ev) {
    const st = this.state;
    const input = this.describeEvent(ev);
    const recent = formatLogForPrompt(this.recentLog('__dm__', 14).concat(this.sql.exec("SELECT * FROM log WHERE vis != 'all' ORDER BY id DESC LIMIT 4").toArray().reverse().map(r => ({ ...r, data: JSON.parse(r.data) }))).sort((a, b) => a.id - b.id).filter(e => e.kind !== 'chat'), st);
    const { memories, refs } = this.retrieve(input + ' ' + recent.slice(-1500));
    const { result, usage, model } = await this.withAI(() => runDM(this.env, st, { recent, memories, refs, input, event: ev }));
    st.turnCount++;
    this.applyDM(result, ev);
    await this.maybeSummarize();
  }

  applyDM(r, ev) {
    const st = this.state; const actor = ev.actions?.[0]?.player;
    const privateOnly = ev.type === 'actions' && ev.actions.every(a => a.mode === 'private');
    const oocOnly = ev.type === 'actions' && ev.actions.every(a => a.mode === 'ooc');
    if (r.scene) { if (r.scene.art) st.world.scene = r.scene.art; if (r.scene.location_name) st.world.locationName = clip(r.scene.location_name, 60); if (r.scene.time_of_day) st.world.timeOfDay = r.scene.time_of_day; }
    if (r.narration && String(r.narration).trim()) this.addLog('dm', { text: clip(r.narration, 4000), speakers: (r.speakers || []).slice(0, 4), scene: st.world.scene }, { vis: privateOnly ? actor : 'all' });
    if (r.ooc_answer) this.addLog('ooc', { text: clip(r.ooc_answer, 2000), to: actor }, { vis: privateOnly ? actor : 'all' });
    for (const p of r.private_narration || []) if (st.characters[p.player]) this.addLog('dm', { text: clip(p.text, 2000), private: true }, { vis: p.player });
    if (!oocOnly || (r.mutations || []).length) {
      const { events, flags } = applyMutations(st, r.mutations || [], { rng, actor });
      this.logEvents(events);
      for (const m of flags.memories) this.sql.exec('INSERT INTO memories (ts, kind, text, tags, importance) VALUES (?, ?, ?, ?, ?)', Date.now(), 'fact', m.text, m.tags, m.importance);
      if (flags.errors.length) console.log('mutation issues', flags.errors);
      if (flags.combatEnded) this.afterCombatEvents();
      if (flags.combatStarted) { st.pendingRolls = []; this.ctx.storage.setAlarm(Date.now() + 46000); }
    }
    for (const q of (r.roll_requests || []).slice(0, 4)) {
      if (!st.characters[q.player] || st.characters[q.player].dead) continue;
      st.pendingRolls.push({ id: E.uid('r'), player: q.player, type: q.type, skill: q.skill && SKILL_NAMES[q.skill] ? q.skill : q.type === 'skill' ? 'perception' : undefined, ability: q.ability, dc: Number.isInteger(q.dc) ? Math.max(1, Math.min(35, q.dc)) : undefined, advantage: q.advantage || 'none', reason: clip(q.reason, 120), target_ac: q.target_ac, dice: q.dice, created: Date.now() });
    }
    if ((r.dm_rolls || []).length && ev.type !== 'dm_roll_results') {
      const results = r.dm_rolls.slice(0, 6).filter(x => E.isDiceExpr(x.dice)).map(x => ({ label: clip(x.label, 80), total: E.rollExpr(x.dice, rng, { allowNegative: true }).total, dc: x.dc }));
      if (results.length) { this.addLog('system', { text: '🎲 The DM rolls dice behind the screen…', quiet: false, hidden: true }); this.queue.push({ type: 'dm_roll_results', results }); }
    }
    if (r.awaiting && !oocOnly) st.awaiting = { players: (r.awaiting.players || []).filter(p => st.characters[p]), mode: r.awaiting.mode || 'any', prompt: clip(r.awaiting.prompt || '', 140) };
    if (r.suggestions && !oocOnly) st.suggestions = { p1: (r.suggestions.p1 || []).slice(0, 5).map(s => clip(s, 40)), p2: (r.suggestions.p2 || []).slice(0, 5).map(s => clip(s, 40)) };
    if (st.pendingRolls.length) st.awaiting = { players: [...new Set(st.pendingRolls.map(x => x.player))], mode: 'each', prompt: 'Roll the dice!' };
  }

  async maybeSummarize() {
    const st = this.state; const rows = this.sql.exec("SELECT * FROM log WHERE id > ? AND kind IN ('dm','player','roll','system') ORDER BY id LIMIT 60", st.chronicleUpTo || 0).toArray();
    if (rows.length < 48) return;
    const entries = rows.map(r => ({ ...r, data: JSON.parse(r.data) }));
    try {
      const r = await this.withAI(() => summarize(this.env, st, formatLogForPrompt(entries, st)));
      st.chronicle = r.chronicle; st.chronicleUpTo = rows[rows.length - 1].id;
      for (const f of r.facts) this.sql.exec('INSERT INTO memories (ts, kind, text, tags, importance) VALUES (?, ?, ?, ?, ?)', Date.now(), 'fact', clip(f.text, 300), clip(f.tags || '', 120), Math.max(1, Math.min(3, f.importance || 1)));
    } catch (e) { console.error('summary failed', e.message); }
  }

  async doRecap() {
    const st = this.state;
    const recent = formatLogForPrompt(this.recentLog('__dm__', 20), st);
    const r = await this.withAI(() => recap(this.env, st, recent));
    st.lastRecapAt = Date.now(); this.addLog('recap', { text: clip(r.text, 1500) });
  }
}
