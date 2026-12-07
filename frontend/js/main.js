// App bootstrap, screen routing, home & lobby screens, and the in-game shell.
import { app, workerUrl, setWorkerUrl, sessions, saveSession, removeSession, currentSession, prefs, applyPrefs, inviteLink } from './app.js';
import { Connection, api } from './net.js';
import { $, esc, toast, modal, ICONS, timeAgo, closeAllModals } from './ui/dom.js';
import { sceneSVG, portraitHTML } from './ui/art.js';
import { showRoll } from './ui/dice.js';
import { unlock, sfx, speak } from './ui/audio.js';
import * as Wizard from './ui/wizard.js';
import * as Adventure from './ui/adventure.js';
import * as Sheet from './ui/sheet.js';
import * as Inventory from './ui/inventory.js';
import * as Spells from './ui/spells.js';
import * as MapTab from './ui/map.js';
import * as Journal from './ui/journal.js';
import * as Party from './ui/party.js';
import * as Settings from './ui/settings.js';
import { RACES, CLASSES } from './rules/data.js';

const TABS = [
  ['adventure', 'Adventure', Adventure], ['hero', 'Hero', Sheet], ['pack', 'Pack', Inventory], ['magic', 'Magic', Spells],
  ['map', 'Map', MapTab], ['journal', 'Journal', Journal], ['party', 'Party', Party], ['gear', 'Settings', Settings],
];
const root = () => document.getElementById('app');
let unread = { party: 0 };

// ------------------------------------------------------------ boot
function boot() {
  applyPrefs();
  document.addEventListener('pointerdown', unlock, { once: true });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('transfer')) {
    try { const d = JSON.parse(decodeURIComponent(escape(atob(hash.get('transfer'))))); if (d.w && !workerUrl()) setWorkerUrl(d.w); saveSession({ campaignId: d.c, token: d.t, playerId: d.p, code: d.k }); toast('Session transferred to this device.', 'gold'); } catch { toast('That transfer link is invalid.', 'err'); }
    history.replaceState(null, '', location.pathname + location.search);
  }
  const s = currentSession();
  if (s && workerUrl()) connect(s); else renderHome();
}

export function connect(session) {
  app.conn?.close(); app.session = session; app.state = null; app.log = []; app.screen = 'loading'; app.tab = 'adventure';
  root().innerHTML = `<div class="screen nonav center" style="padding-top:28vh"><div class="big-title">Setting sail…</div><p class="muted">Connecting to your campaign <b>${esc(session.code || '')}</b></p><button class="btn ghost small" id="cancel">Back to the docks</button></div>`;
  $('#cancel').onclick = () => { app.conn?.close(); app.conn = null; localStorage.removeItem('saltmarsh.current'); renderHome(); };
  app.conn = new Connection({ baseUrl: workerUrl(), session, onMessage, onStatus: s => { app.status = s; if (s === 'deleted') { removeSession(session.campaignId); toast('This campaign was deleted.', 'err'); app.conn.close(); renderHome(); } else if (s === 'kicked') { toast('Your seat was freed by the host. Rejoin with the room code.', 'err'); app.conn.close(); renderHome(); } updateStatus(); } });
}

function onMessage(m) {
  switch (m.t) {
    case 'hello': app.state = m.state; app.log = m.log; app.lastSeenId = m.log.at(-1)?.id || 0; saveSession({ ...app.session, code: m.state.code, charName: m.state.characters[m.state.you]?.name, name: m.state.players[m.state.you]?.name }); route(true); break;
    case 'update': {
      const fresh = (m.log || []).filter(e => !app.log.some(x => x.id === e.id)); app.log.push(...fresh);
      if (m.state) app.state = m.state; route(false, fresh); break;
    }
    case 'history': { const older = m.log.filter(e => !app.log.some(x => x.id === e.id)); app.log = [...older, ...app.log]; if (!older.length) app.noMoreHistory = true; Adventure.onHistory?.(older); Journal.onHistory?.(older); break; }
    case 'assist': Wizard.onAssist(m.data); break;
    case 'refs': Settings.onRefs?.(m.list); break;
    case 'error': toast(m.msg, 'err', 4200); Adventure.onError?.(m.msg); break;
    case 'deleted': removeSession(app.session.campaignId); app.conn.close(); toast('Campaign deleted.', 'err'); renderHome(); break;
  }
}

function effects(fresh) {
  for (const e of fresh) {
    if (e.kind === 'roll' && !e.data.abilitySets) showRoll(e.data, { name: e.data.npc ? '' : app.nameOf(e.actor) });
    else if (e.kind === 'roll' && e.data.abilitySets) showRoll(e.data, { name: app.state.players[e.actor]?.name });
    else if (e.kind === 'dm') { sfx.bell(); speak(e.data.text); }
    else if (e.kind === 'system') { if (e.data.levelUp === app.you) { sfx.levelup(); toast('🎉 Level up available! Open your Hero tab.', 'gold', 5000); } else if (e.data.quest) { sfx.quest(); if (e.data.big) toast(e.data.text, 'gold'); } else if (e.data.heal) sfx.heal(); else if (e.data.dmg) sfx.hit(); }
    else if (e.kind === 'combat') { if (e.data.turn === app.you) { sfx.turn(); toast('⚔️ Your turn!', 'gold', 2000); } if (e.data.dmg) Adventure.floater?.(e.data.dmg.target, e.data.dmg.amount, e.data.dmg.crit ? 'crit' : ''); if (e.data.heal) Adventure.floater?.(e.data.heal.target, '+' + e.data.heal.amount, 'heal'); }
    else if (e.kind === 'chat' && e.actor !== app.you && app.tab !== 'party') { unread.party++; sfx.tap(); }
    else if (e.kind === 'recap') sfx.quest();
  }
}

function desiredScreen() {
  const st = app.state; if (!st) return 'loading';
  const me = st.characters[st.you];
  if (!st.started) return app.wizardOpen && !me ? 'wizard' : 'lobby';
  if (!me || (me.dead && Wizard.wantsNew)) return 'wizard';
  return 'game';
}
function route(initial, fresh = []) {
  const want = desiredScreen();
  if (want !== app.screen) { app.screen = want; closeAllModals(); if (want === 'wizard') Wizard.mount(root(), app); else if (want === 'lobby') renderLobby(); else if (want === 'game') renderGame(); }
  else if (want === 'lobby') renderLobby(); else if (want === 'game') updateGame(fresh); else if (want === 'wizard') Wizard.update?.(app);
  if (!initial) effects(fresh);
}
function updateStatus() { const d = document.querySelector('#conn'); if (d) { d.className = 'dot ' + ({ online: 'on', connecting: 'wait', reconnecting: 'wait', offline: 'off' }[app.status] || ''); d.title = app.status; } }

// ------------------------------------------------------------ home
export function renderHome() {
  app.screen = 'home'; app.session = null;
  const list = sessions(); const w = workerUrl(); const params = new URLSearchParams(location.search); const joinCode = (params.get('join') || '').toUpperCase().slice(0, 4);
  root().innerHTML = `<div class="screen nonav">
    <div class="hero"><div class="hero-art">${sceneSVG('docks', 'dusk', 'fog', { h: 150 })}</div><h1>Ghosts of Saltmarsh</h1><div class="tag">A two-player D&amp;D adventure with an AI Dungeon Master</div></div>
    ${!w ? `<div class="panel" style="margin-top:12px"><h3>⚙️ Connect to your game server</h3><p class="small muted">Paste the URL of your Cloudflare Worker (from the deploy script). It is saved on this device.</p><input id="wurl" type="url" placeholder="https://saltmarsh-dm.yourname.workers.dev"><button class="btn gold block" id="wsave" style="margin-top:8px">Save server</button></div>` : ''}
    <div class="panel" style="margin-top:12px"><h3>⚓ Join a campaign</h3><p class="small muted">Enter the 4-letter room code from your friend's screen.</p>
      <div class="codebox" id="codebox">${[0, 1, 2, 3].map(i => `<input type="text" maxlength="1" inputmode="text" autocapitalize="characters" autocomplete="off" value="${esc(joinCode[i] || '')}" aria-label="Code letter ${i + 1}">`).join('')}</div>
      <label class="f">Your name</label><input id="jname" type="text" maxlength="24" placeholder="e.g. Sam" value="${esc(localStorage.getItem('saltmarsh.name') || '')}">
      <button class="btn gold block" id="joinbtn" style="margin-top:10px" ${!w ? 'disabled' : ''}>Join Game</button></div>
    <div class="panel"><h3>🏴‍☠️ Host a new campaign</h3><p class="small muted">You'll get a room code to share. Both of you play from your own phones — no one has to be the DM.</p>
      <label class="f">Your name</label><input id="cname" type="text" maxlength="24" placeholder="e.g. Alex" value="${esc(localStorage.getItem('saltmarsh.name') || '')}">
      <div id="accwrap" class="hidden"><label class="f">Access code (set by whoever deployed the server)</label><input id="acc" type="password" placeholder="Access code"></div>
      <button class="btn gold block" id="createbtn" style="margin-top:10px" ${!w ? 'disabled' : ''}>Create Campaign</button>
      <label class="btn ghost block small" style="margin-top:8px">📦 Restore from a backup file<input type="file" id="restore" accept=".json,application/json" hidden></label></div>
    ${list.length ? `<div class="panel"><h3>📜 Your campaigns</h3><div class="col">${list.map(s => `<div class="session"><div class="meta"><b>${esc(s.charName || s.name || 'Adventurer')}</b><span class="small muted">Room ${esc(s.code || '????')} · ${s.lastPlayed ? timeAgo(s.lastPlayed) : ''}</span></div><button class="btn small gold" data-resume="${esc(s.campaignId)}">Resume</button><button class="btn small ghost" data-forget="${esc(s.campaignId)}" aria-label="Forget">✕</button></div>`).join('')}</div></div>` : ''}
    <p class="tiny muted center" style="margin-top:16px">${w ? `Server: ${esc(w)} · <a href="#" id="chgsrv">change</a>` : ''}<br>Uses the D&amp;D 5e SRD 5.1 (CC-BY-4.0). Not affiliated with Wizards of the Coast.</p></div>`;
  const boxes = [...document.querySelectorAll('#codebox input')];
  boxes.forEach((b, i) => { b.addEventListener('input', () => { b.value = b.value.replace(/[^a-z]/gi, '').toUpperCase().slice(-1); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); }); b.addEventListener('keydown', e => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) boxes[i - 1].focus(); }); b.addEventListener('paste', e => { const t = (e.clipboardData.getData('text') || '').replace(/[^a-z]/gi, '').toUpperCase(); if (t.length >= 4) { e.preventDefault(); boxes.forEach((x, k) => x.value = t[k] || ''); } }); });
  if (w) api(w, '/api/health').then(h => { if (h.accessCodeRequired) $('#accwrap').classList.remove('hidden'); }).catch(() => toast('Can\'t reach the game server. Check your connection or the server URL.', 'err', 5000));
  $('#wsave')?.addEventListener('click', () => { const u = $('#wurl').value.trim(); if (!/^https?:\/\//.test(u)) return toast('Enter a full URL starting with https://', 'err'); setWorkerUrl(u); renderHome(); });
  $('#chgsrv')?.addEventListener('click', e => { e.preventDefault(); localStorage.removeItem('saltmarsh.worker'); if (window.SALTMARSH_CONFIG) window.SALTMARSH_CONFIG.WORKER_URL = ''; renderHome(); });
  $('#joinbtn').onclick = async () => {
    const code = boxes.map(b => b.value).join(''); const name = $('#jname').value.trim() || 'Player';
    if (code.length !== 4) return toast('Enter the 4-letter code.', 'err');
    localStorage.setItem('saltmarsh.name', name); $('#joinbtn').disabled = true;
    try { const r = await api(w, '/api/join', { code, playerName: name }); const s = { campaignId: r.campaignId, token: r.token, playerId: r.playerId, code: r.code, name }; saveSession(s); history.replaceState(null, '', location.pathname); connect(s); }
    catch (e) { toast(e.message, 'err', 5000); $('#joinbtn').disabled = false; }
  };
  $('#createbtn').onclick = async () => {
    const name = $('#cname').value.trim() || 'Player'; localStorage.setItem('saltmarsh.name', name); $('#createbtn').disabled = true;
    try { const r = await api(w, '/api/create', { playerName: name, accessCode: $('#acc')?.value || '' }); const s = { campaignId: r.campaignId, token: r.token, playerId: r.playerId, code: r.code, name }; saveSession(s); connect(s); }
    catch (e) { toast(e.message, 'err', 5000); $('#createbtn').disabled = false; }
  };
  $('#restore').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try { const backup = JSON.parse(await f.text()); if (backup.format !== 'saltmarsh-campaign-backup') throw new Error('Not a Saltmarsh backup file'); const name = $('#cname').value.trim() || backup.state?.players?.p1?.name || 'Player'; const r = await api(w, '/api/create', { playerName: name, accessCode: $('#acc')?.value || '', backup }); const s = { campaignId: r.campaignId, token: r.token, playerId: r.playerId, code: r.code, name }; saveSession(s); toast('Campaign restored! New room code: ' + r.code, 'gold', 6000); connect(s); }
    catch (e) { toast('Restore failed: ' + e.message, 'err', 5000); }
  };
  root().querySelectorAll('[data-resume]').forEach(b => b.onclick = () => { const s = sessions().find(x => x.campaignId === b.dataset.resume); if (s) { saveSession(s); connect(s); } });
  root().querySelectorAll('[data-forget]').forEach(b => b.onclick = () => { removeSession(b.dataset.forget); renderHome(); });
}

// ------------------------------------------------------------ lobby
function renderLobby() {
  const st = app.state; const host = st.players[st.you]?.host;
  const slot = pid => { const p = st.players[pid]; const ch = st.characters[pid]; if (!p) return `<div class="session"><div class="portrait md" style="display:grid;place-items:center;font-size:1.4rem">?</div><div class="meta"><b class="muted">Waiting for a friend…</b><span class="small muted">Share the room code</span></div></div>`;
    return `<div class="session"><div class="portrait md">${ch ? portraitHTML(ch.portrait, ch.name) : ''}</div><div class="meta"><b>${esc(ch?.name || p.name)}</b><span class="small muted">${ch ? `${esc(RACES[ch.race]?.name)} ${esc(CLASSES[ch.cls]?.name)} · played by ${esc(p.name)}` : `${esc(p.name)} is creating a character…`}</span></div><span class="small ${p.ready ? 'green' : 'muted'}">${p.ready ? '✔ Ready' : st.online?.[pid] ? 'online' : 'offline'}</span></div>`; };
  const me = st.characters[st.you]; const ready = st.players[st.you]?.ready; const alone = !st.players.p2;
  const allReady = ['p1', 'p2'].filter(p => st.players[p]).every(p => st.players[p].ready && st.characters[p]);
  root().innerHTML = `<div class="screen nonav"><div class="hero"><div class="hero-art">${sceneSVG('tavern', 'night', '', { h: 130 })}</div></div>
    <div class="panel center" style="margin-top:12px"><div class="small muted">ROOM CODE</div><div class="roomcode">${esc(st.code)}</div><div class="row" style="justify-content:center;margin-top:8px"><button class="btn small" id="share">📤 Share invite</button><button class="btn small ghost" id="copy">Copy code</button></div></div>
    <div class="panel"><h3>The Party</h3><div class="col">${slot('p1')}${slot('p2')}</div></div>
    <div class="panel"><div class="col">
      ${me ? `<button class="btn block ${ready ? 'ghost' : 'gold'}" id="ready">${ready ? 'Not ready yet' : '✔ I\'m ready'}</button>` : ''}
      <button class="btn block ${me ? 'ghost' : 'gold'}" id="edit">${me ? '📜 View my character' : '🧙 Create your character'}</button>
      ${host ? `<button class="btn block gold" id="start" ${allReady && !alone ? '' : 'disabled'}>🌊 Begin the Adventure</button>${alone && ready ? '<button class="btn block ghost small" id="solo">Start solo (designed for two)</button>' : ''}` : `<p class="small muted center">The host starts the adventure once both of you are ready.</p>`}
      <button class="btn block ghost small" id="leave">← Back to the docks</button></div></div></div>`;
  $('#share').onclick = async () => { const url = inviteLink(st.code); try { if (navigator.share) await navigator.share({ title: 'Join my D&D campaign', text: `Join my Ghosts of Saltmarsh campaign! Room code: ${st.code}`, url }); else { await navigator.clipboard.writeText(url); toast('Invite link copied!'); } } catch {} };
  $('#copy').onclick = () => navigator.clipboard?.writeText(st.code).then(() => toast('Code copied'));
  $('#ready')?.addEventListener('click', () => app.send({ t: 'ready', ready: !ready }));
  $('#edit').onclick = () => { if (me) Sheet.openSheetModal(app, st.you); else { app.wizardOpen = true; route(true); } };
  $('#start')?.addEventListener('click', () => app.send({ t: 'start' }));
  $('#solo')?.addEventListener('click', () => app.send({ t: 'start', solo: true }));
  $('#leave').onclick = () => { app.conn?.close(); app.conn = null; localStorage.removeItem('saltmarsh.current'); renderHome(); };
}

// ------------------------------------------------------------ game shell
function renderGame() {
  root().innerHTML = `<div class="screen" id="gscreen"><div id="tab"></div></div>
    <nav class="nav"><div class="in">${TABS.map(([k, label]) => `<button data-tab="${k}" class="${app.tab === k ? 'active' : ''}" aria-label="${label}">${ICONS[k]}<span>${label}</span>${k === 'party' ? '<i class="badge hidden" id="pbadge"></i>' : ''}${k === 'hero' ? '<i class="badge hidden" id="hbadge">!</i>' : ''}</button>`).join('')}</div></nav>`;
  root().querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sfx.tap(); switchTab(b.dataset.tab); });
  switchTab(app.tab, true);
}
export function switchTab(k, force) {
  if (app.tab === k && !force) { if (k === 'adventure') Adventure.scrollToEnd?.(); return; }
  const prev = TABS.find(t => t[0] === app.tab)?.[2]; prev?.unmount?.();
  app.tab = k; if (k === 'party') unread.party = 0;
  root().querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === k));
  const mod = TABS.find(t => t[0] === k)[2]; const el = $('#tab'); window.scrollTo(0, 0);
  mod.mount(el, app); badges();
}
function updateGame(fresh) {
  const mod = TABS.find(t => t[0] === app.tab)[2]; const el = $('#tab'); if (!el) return renderGame();
  const focused = document.activeElement && el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (mod.update) mod.update(el, app, fresh, focused); else if (!focused) mod.mount(el, app);
  badges(); updateStatus();
}
function badges() { const pb = $('#pbadge'); if (pb) { pb.textContent = unread.party; pb.classList.toggle('hidden', !unread.party); } const hb = $('#hbadge'); if (hb) hb.classList.toggle('hidden', !(app.me?.levelUpPending > 0)); }

window.addEventListener('saltmarsh:home', () => { app.conn?.close(); app.conn = null; localStorage.removeItem('saltmarsh.current'); renderHome(); });
window.addEventListener('saltmarsh:route', () => { app.screen = null; route(true); });
boot();
