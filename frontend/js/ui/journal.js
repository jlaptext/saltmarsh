// Quest journal: quests, clues, NPCs, personal notes, story history and recaps.
import { esc, md, debounce, timeAgo } from './dom.js';
import { npcSVG } from './art.js';

let A, el, sub = 'quests', q = '';
export function mount(root, app) { A = app; el = root; draw(); }
export function update(root, app, fresh, focused) { A = app; if (!focused) draw(); }
export function onHistory() { if (el && sub === 'story') draw(); }
const saveNote = debounce(text => A.send({ t: 'note', text }), 900);
const ATT = { friendly: '#52b46f', helpful: '#52b46f', allied: '#52b46f', neutral: '#9aa', wary: '#e3a33a', suspicious: '#e3a33a', unfriendly: '#e0645d', hostile: '#c0453f' };

function draw() {
  const st = A.state;
  const active = st.quests.filter(x => x.status === 'active'); const done = st.quests.filter(x => x.status !== 'active');
  const tabs = [['quests', `Quests (${active.length})`], ['clues', `Clues (${st.clues.length})`], ['npcs', `People (${Object.keys(st.npcs).length})`], ['notes', 'My notes'], ['story', 'Story so far']];
  let body = '';
  if (sub === 'quests') body = `${active.map(qq => `<div class="parch" style="margin-bottom:10px"><h3 style="margin:0 0 4px">📜 ${esc(qq.title)}</h3>${qq.giver ? `<div class="small muted">From ${esc(qq.giver)}</div>` : ''}<ul class="small" style="margin:6px 0;padding-left:18px">${(qq.objectives || []).map(o => `<li style="${o.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(o.text)}</li>`).join('')}</ul>${(qq.notes || []).length ? `<div class="small muted">${qq.notes.slice(-3).map(esc).join('<br>')}</div>` : ''}</div>`).join('') || '<div class="panel"><p class="muted">No active quests. Talk to the townsfolk!</p></div>'}
      ${done.length ? `<div class="panel"><h3>Completed &amp; failed</h3>${done.map(qq => `<div class="li"><span>${qq.status === 'completed' ? '✅' : '❌'}</span><span class="grow">${esc(qq.title)}</span></div>`).join('')}</div>` : ''}`;
  else if (sub === 'clues') body = st.clues.length ? [...st.clues].reverse().map(c => `<div class="panel"><h3>🔎 ${esc(c.title)}</h3><p class="small">${esc(c.text)}</p><p class="tiny muted">Day ${c.day || '?'}</p></div>`).join('') : '<div class="panel"><p class="muted">No clues yet. Keep your eyes open.</p></div>';
  else if (sub === 'npcs') body = Object.values(st.npcs).length ? `<div class="list panel">${Object.values(st.npcs).map(n => `<div class="li"><div class="portrait md">${npcSVG(n.name)}</div><div class="grow"><b>${esc(n.name)}</b>${n.status && n.status !== 'alive' ? ` <span class="cond">${esc(n.status)}</span>` : ''}<div class="sub">${esc(n.role || '')}${n.location ? ' · ' + esc(A.state.locations[n.location]?.name || n.location) : ''}</div>${(n.notes || []).length ? `<div class="small" style="margin-top:2px">${n.notes.slice(-2).map(esc).join(' · ')}</div>` : ''}</div><span class="tiny" style="color:${ATT[String(n.attitude).toLowerCase()] || '#9aa'}">${esc(n.attitude || '')}</span></div>`).join('')}</div>` : '<div class="panel"><p class="muted">You haven\'t met anyone notable yet.</p></div>';
  else if (sub === 'notes') body = `<div class="panel"><p class="small muted">Private notes only you can see. Saved automatically.</p><textarea id="notes" rows="14" placeholder="Suspects, names, prices, plans…">${esc(st.personalNote || '')}</textarea></div>`;
  else if (sub === 'story') {
    const entries = A.log.filter(e => ['dm', 'recap', 'player'].includes(e.kind)).filter(e => !q || JSON.stringify(e.data).toLowerCase().includes(q.toLowerCase()));
    body = `<div class="row" style="margin-bottom:8px"><input id="srch" type="text" placeholder="Search the story…" value="${esc(q)}"><button class="btn small" id="recap">📖 Recap</button></div>
      ${!A.noMoreHistory ? '<button class="btn small ghost block" id="older">Load earlier events</button>' : ''}
      ${entries.map(e => e.kind === 'player' ? `<p class="small" style="margin:6px 0"><b class="gold">${esc(e.data.name || A.nameOf(e.actor))}:</b> ${esc(e.data.text)}</p>` : `<div class="${e.kind === 'recap' ? 'recap' : 'parch dm'}" style="margin:8px 0;font-size:.95rem">${e.kind === 'recap' ? '<h4>📖 RECAP</h4>' : ''}${md(e.data.text)}<div class="tiny muted" style="margin-top:4px">${timeAgo(e.ts)}</div></div>`).join('') || '<p class="muted">Nothing yet.</p>'}`;
  }
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc">Quest Journal</div><div class="sub">${esc(st.world.chapter || '')}</div></div></div><div class="tabs">${tabs.map(([k, l]) => `<button class="${sub === k ? 'on' : ''}" data-sub="${k}">${esc(l)}</button>`).join('')}</div>${body}`;
  el.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { sub = b.dataset.sub; draw(); });
  el.querySelector('#notes')?.addEventListener('input', e => saveNote(e.target.value));
  el.querySelector('#srch')?.addEventListener('change', e => { q = e.target.value; draw(); });
  el.querySelector('#recap')?.addEventListener('click', () => { A.send({ t: 'recap' }); });
  el.querySelector('#older')?.addEventListener('click', () => A.send({ t: 'history', before: A.log[0]?.id }));
}
