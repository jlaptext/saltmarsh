// Party: player-to-player chat (out of character), companion's sheet, NPC companions and ship.
import { esc, timeAgo } from './dom.js';
import { portraitHTML, npcSVG } from './art.js';
import { openSheetModal } from './sheet.js';
import { RACES, CLASSES } from '../rules/data.js';

let A, el;
export function mount(root, app) { A = app; el = root; draw(true); }
export function update(root, app, fresh, focused) { A = app; const chats = (fresh || []).filter(e => e.kind === 'chat'); if (chats.length && el.querySelector('#chat')) appendChats(chats); if (!focused) drawTop(); }
function chatHTML(e) { return `<div class="msg ${e.actor === A.you ? 'mine' : ''}"><div class="who">${esc(e.data.name)} · ${timeAgo(e.ts)}</div>${esc(e.data.text)}</div>`; }
function appendChats(list) { const box = el.querySelector('#chat'); box.querySelector('.empty')?.remove(); box.insertAdjacentHTML('beforeend', list.map(chatHTML).join('')); box.scrollTop = box.scrollHeight; }
function drawTop() {
  const st = A.state; const box = el.querySelector('#ptop'); if (!box) return;
  box.innerHTML = `<div class="panel"><h3>The adventurers</h3><div class="col">${['p1', 'p2'].map(p => { const c = st.characters[p]; const pl = st.players[p]; if (!pl) return '<div class="session"><div class="meta"><b class="muted">Empty seat</b><span class="small muted">Share the room code ' + esc(st.code) + '</span></div></div>'; return `<button class="session" data-sheet="${p}"><div class="portrait md">${c ? portraitHTML(c.portrait, c.name) : ''}</div><div class="meta" style="text-align:left"><b>${esc(c?.name || pl.name)}</b><span class="small muted">${c ? `Lvl ${c.level} ${esc(RACES[c.race]?.name)} ${esc(CLASSES[c.cls]?.name)} · HP ${c.hp.cur}/${c.hp.max}` : 'no character'} · ${esc(pl.name)}</span></div><span class="dot ${st.online?.[p] ? 'on' : 'off'}"></span></button>`; }).join('')}</div></div>
    ${st.companions.length ? `<div class="panel"><h3>🤝 Companions</h3>${st.companions.map(c => `<div class="li"><div class="portrait md">${npcSVG(c.name)}</div><div class="grow"><b>${esc(c.name)}</b>${c.active ? '' : ' <span class="tiny muted">(away)</span>'}<div class="sub">HP ${c.hp}/${c.maxHp} · AC ${c.ac}${c.note ? ' · ' + esc(c.note) : ''}</div></div></div>`).join('')}<p class="tiny muted">Companions act on their own in combat. Talk to them through the DM.</p></div>` : ''}
    ${st.ship ? `<div class="panel"><h3>⛵ ${esc(st.ship.name)}</h3><p class="small">Hull ${st.ship.hp}/${st.ship.maxHp} · AC ${st.ship.ac} · Speed ${esc(st.ship.speed)}${st.ship.note ? ' · ' + esc(st.ship.note) : ''}</p></div>` : ''}`;
  box.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => openSheetModal(A, b.dataset.sheet));
}
function draw() {
  const chats = A.log.filter(e => e.kind === 'chat');
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc">Party</div><div class="sub">Room code ${esc(A.state.code)}</div></div></div><div id="ptop"></div>
    <div class="panel"><h3>💬 Table talk <span class="tiny muted">(out of character — the DM doesn't read this)</span></h3><div class="chat" id="chat">${chats.map(chatHTML).join('') || '<p class="small muted empty">Plan your next move together here.</p>'}</div>
    <div class="composer" style="margin-top:8px"><textarea id="chatin" rows="1" placeholder="Message your companion…" maxlength="600"></textarea><button class="send" id="chatsend" aria-label="Send"><svg viewBox="0 0 24 24"><path d="M3 20l18-8L3 4l2 8zm2-8h8"/></svg></button></div></div>`;
  drawTop();
  const box = el.querySelector('#chat'); box.scrollTop = box.scrollHeight;
  const send = () => { const t = el.querySelector('#chatin'); if (!t.value.trim()) return; A.send({ t: 'chat', text: t.value.trim() }); t.value = ''; };
  el.querySelector('#chatsend').onclick = send;
  el.querySelector('#chatin').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
}
