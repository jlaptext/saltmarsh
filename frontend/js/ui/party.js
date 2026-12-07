// Party: player-to-player chat (out of character), companion's sheet, NPC companions and ship.
import { esc, timeAgo } from './dom.js';
import { portraitHTML, npcSVG } from './art.js';
import { openSheetModal } from './sheet.js';
import { RACES, CLASSES } from '../rules/data.js';
import * as SH from '../rules/ships.js';

let A, el;
export function mount(root, app) { A = app; el = root; draw(true); }
export function update(root, app, fresh, focused) { A = app; const chats = (fresh || []).filter(e => e.kind === 'chat'); if (chats.length && el.querySelector('#chat')) appendChats(chats); if (!focused) drawTop(); }
function chatHTML(e) { return `<div class="msg ${e.actor === A.you ? 'mine' : ''}"><div class="who">${esc(e.data.name)} · ${timeAgo(e.ts)}</div>${esc(e.data.text)}</div>`; }
function appendChats(list) { const box = el.querySelector('#chat'); box.querySelector('.empty')?.remove(); box.insertAdjacentHTML('beforeend', list.map(chatHTML).join('')); box.scrollTop = box.scrollHeight; }
function drawTop() {
  const st = A.state; const box = el.querySelector('#ptop'); if (!box) return;
  box.innerHTML = `<div class="panel"><h3>The adventurers</h3><div class="col">${['p1', 'p2'].map(p => { const c = st.characters[p]; const pl = st.players[p]; if (!pl) return '<div class="session"><div class="meta"><b class="muted">Empty seat</b><span class="small muted">Share the room code ' + esc(st.code) + '</span></div></div>'; return `<button class="session" data-sheet="${p}"><div class="portrait md">${c ? portraitHTML(c.portrait, c.name) : ''}</div><div class="meta" style="text-align:left"><b>${esc(c?.name || pl.name)}</b><span class="small muted">${c ? `Lvl ${c.level} ${esc(RACES[c.race]?.name)} ${esc(CLASSES[c.cls]?.name)} · HP ${c.hp.cur}/${c.hp.max}` : 'no character'} · ${esc(pl.name)}</span></div><span class="dot ${st.online?.[p] ? 'on' : 'off'}"></span></button>`; }).join('')}</div></div>
    ${st.companions.length ? `<div class="panel"><h3>🤝 Companions</h3>${st.companions.map(c => `<div class="li"><div class="portrait md">${npcSVG(c.name)}</div><div class="grow"><b>${esc(c.name)}</b>${c.active ? '' : ' <span class="tiny muted">(away)</span>'}<div class="sub">HP ${c.hp}/${c.maxHp} · AC ${c.ac}${c.note ? ' · ' + esc(c.note) : ''}</div></div></div>`).join('')}<p class="tiny muted">Companions act on their own in combat. Talk to them through the DM.</p></div>` : ''}
    ${st.ship ? shipPanel(st) : ''}`;
  box.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => openSheetModal(A, b.dataset.sheet));
  box.querySelectorAll('[data-role]').forEach(sel => sel.onchange = () => A.send({ t: 'ship', op: 'assign', role: sel.dataset.role, who: sel.value === 'npc' ? 'npc' : sel.value || 'none', name: sel.value === 'npc' ? (prompt('NPC officer name?') || 'NPC officer') : undefined, mod: sel.value === 'npc' ? 2 : undefined }));
  box.querySelectorAll('[data-shipact]').forEach(b => b.onclick = () => A.send({ t: 'ship', op: b.dataset.shipact }));
}

// Ship status (Ghosts of Saltmarsh appendix A rules run by the server): components, crew, officers and actions.
function shipPanel(st) {
  const s = st.ship;
  if (!s.type) return `<div class="panel"><h3>⛵ ${esc(s.name)}</h3><p class="small">Hull ${s.hp}/${s.maxHp} · AC ${s.ac}</p></div>`;
  const t = SH.shipInfo(s); const day = st.world?.day || 0; const q = SH.quality(s, day); const pace = SH.travelPace(s);
  const bar = (cur, max) => { const p = Math.max(0, Math.min(100, Math.round(cur / max * 100))); return `<div class="hpbar"><i class="${p < 34 ? 'low' : p < 67 ? 'mid' : ''}" style="width:${p}%"></i></div>`; };
  const comps = Object.entries(s.components).map(([k, c]) => { const d = SH.compDef(s, k); const max = SH.compMax(s, k); return `<div class="li"><div class="grow"><div class="row spread"><b class="small">${esc(d.name)}</b><span class="tiny muted">AC ${SH.compAC(s, k)}${d.threshold ? ' · threshold ' + d.threshold : ''}${d.kind === 'movement' ? ' · ' + SH.componentSpeed(s, k) + ' ft' : ''}${d.attack ? ` · +${d.attack.b} ${d.attack.d}` : ''}</span></div><div class="tiny">${c.hp}/${max}${c.hp <= 0 ? ' — <b class="red">destroyed</b>' : ''}</div>${bar(c.hp, max)}</div></div>`; }).join('');
  const people = [['', '— none —'], ...['p1', 'p2'].filter(p => st.characters[p]).map(p => [p, st.characters[p].name]), ['npc', 'NPC officer…']];
  const roles = Object.entries(SH.OFFICER_ROLES).map(([r, info]) => { const cur = s.officers?.[r]; const val = typeof cur === 'string' ? cur : cur ? 'npc' : ''; return `<div class="row spread" style="gap:8px;margin:4px 0"><span class="small" title="${esc(info.tip)}"><b>${info.name}</b>${cur && typeof cur === 'object' ? ` <span class="tiny muted">(${esc(cur.name)}, ${cur.mod >= 0 ? '+' : ''}${cur.mod})</span>` : ''}</span><select data-role="${r}" style="max-width:55%">${people.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`; }).join('');
  const me = st.characters[A.you];
  const acts = [me?.background === 'shipwright' && !s.patched ? `<button class="btn ghost small" data-shipact="patch">🔨 I'll Patch It! (+${5 * (2 + Math.floor(((me.level || 1) - 1) / 4))} hull)</button>` : '', s.officers?.bosun === A.you ? `<button class="btn ghost small" data-shipact="repair">🔧 Lead repairs (bosun)</button>` : '', s.officers?.first_mate === A.you ? `<button class="btn ghost small" data-shipact="morale">🎶 Raise morale (first mate)</button>` : ''].filter(Boolean).join(' ');
  return `<div class="panel"><h3>⛵ ${esc(s.name)} <span class="tiny muted">${esc(t.name)} · ${esc(t.size)} ${esc(t.dims)}</span></h3>
    <p class="small">Crew <b>${s.crew}</b>/${t.crew} · quality <b class="${q < 0 ? 'red' : 'gold'}">${q >= 0 ? '+' : ''}${q}</b> · ${SH.shipActions(s)} action(s)/turn · speed ${SH.shipSpeed(s)} ft · ${pace.mph} mph (${pace.perDay} mi/day) · ${s.inPort ? '⚓ in port' : '🌊 at sea'}${s.wind && s.wind !== 'normal' ? ` · wind ${s.wind === 'into' ? 'against you' : 'behind you'}` : ''}${s.mutiny ? ' · <b class="red">MUTINY</b>' : ''}</p>
    <div class="col">${comps}</div>
    <h4 style="margin:10px 0 4px">Officers <span class="tiny muted">(the captain is the only required role)</span></h4>${roles}
    ${s.upgrades?.length ? `<p class="small" style="margin-top:8px"><b>Upgrades:</b> ${s.upgrades.map(u => esc(SH.SHIP_UPGRADES[u.key]?.name || u.key)).join(', ')}</p>` : ''}
    ${acts ? `<div class="row wrap" style="gap:6px;margin-top:8px">${acts}</div>` : ''}
    <p class="tiny muted" style="margin-top:6px">Storms, fog, fire and other hazards are rolled by the server for each officer and the crew. Ask the DM for anything else you want to do with the ship.</p></div>`;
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
