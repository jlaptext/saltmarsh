// Settings: display, audio, game rules, sharing & transfer, host tools (reference notes), backups, usage and credits.
import { esc, toast, modal, confirmBox, promptBox } from './dom.js';
import { prefs, setPref, transferLink, inviteLink, workerUrl, removeSession } from '../app.js';
import { applyVolumes, voices, speak } from './audio.js';
import { SOURCES, OPTIONAL_RULES, normalizeSources, normalizeOptional } from '../rules/sources.js';

let A, el, refs = null;
export function mount(root, app) { A = app; el = root; draw(); if (app.state.players[app.you]?.host) app.send({ t: 'ref_list' }); }
export function update(root, app, fresh, focused) { A = app; if (!focused) draw(); }
export function onRefs(list) { refs = list; if (el) draw(); }

const seg = (key, opts, cur, attr = 'data-set') => `<div class="seg">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" ${attr}="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
const sw = (id, on, label, sub = '') => `<div class="toggle"><span><span class="small">${label}</span>${sub ? `<div class="tiny muted">${sub}</div>` : ''}</span><button class="switch ${on ? 'on' : ''}" id="${id}" aria-label="${label}"></button></div>`;

function draw() {
  const st = A.state; const p = prefs(); const s = st.settings; const host = st.players[st.you]?.host; const u = st.usage || {};
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc">Settings</div><div class="sub">Room ${esc(st.code)}${st.mockAI ? ' · offline demo DM' : ''}</div></div></div>
  <div class="panel"><h3>📱 Display</h3><label class="f">Text size (${p.textSize}px)</label><input type="range" min="13" max="22" value="${p.textSize}" id="ts">${sw('reduced', p.reduced, 'Reduce animations')}${sw('beginner', p.beginner !== false, 'Show beginner explanations', 'Tooltips and helper text')}</div>
  <div class="panel"><h3>🔊 Sound</h3><label class="f">Music &amp; ocean ambience (${p.music}%)</label><input type="range" min="0" max="100" value="${p.music}" id="mus"><label class="f">Sound effects (${p.sfx}%)</label><input type="range" min="0" max="100" value="${p.sfx}" id="sfx">
    ${sw('tts', p.tts, 'Read DM narration aloud', 'Uses your device\'s built-in voices')}${p.tts ? `<label class="f">Voice</label><select id="voice"><option value="">Default</option>${voices().map(v => `<option ${p.voice === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select><label class="f">Speed</label><input type="range" min="0.7" max="1.4" step="0.05" value="${p.ttsRate || 1}" id="rate"><button class="btn small ghost" id="testv" style="margin-top:6px">Test voice</button>` : ''}</div>
  <div class="panel"><h3>🎲 Campaign rules <span class="tiny muted">(shared by both players)</span></h3>
    <label class="f">Narration length</label>${seg('narration', [['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']], s.narration)}
    <label class="f">Combat difficulty</label>${seg('difficulty', [['story', 'Story'], ['standard', 'Standard'], ['hard', 'Hard']], s.difficulty)}
    <label class="f">Campaign tone</label>${seg('tone', [['lighthearted', 'Light'], ['balanced', 'Balanced'], ['grim', 'Grim']], s.tone)}
    <label class="f">Leveling</label>${seg('leveling', [['xp', 'Experience points'], ['milestone', 'Milestones']], s.leveling)}
    <label class="f">Rules language</label>${seg('rules', [['beginner', 'Beginner-friendly'], ['traditional', 'Tabletop terms']], s.rules)}
    ${sw('showDCs', s.showDCs, 'Show difficulty numbers (DCs) on rolls')}</div>
  <div class="panel"><h3>📚 Sourcebooks &amp; optional rules ${host ? '' : '<span class="tiny muted">(host decides)</span>'}</h3><p class="small muted">Only 2014 5e rules are used. Turning a book off hides its options for new characters and level-ups; existing characters keep what they have.</p>
    ${Object.entries(SOURCES).map(([k, src]) => { const on = normalizeSources(s.sources)[k]; return `<div class="toggle"><span><span class="small">${esc(src.name)}</span><div class="tiny muted">${esc(src.edition)}${src.license ? ' · ' + esc(src.license) : ''}</div></span><button class="switch ${on ? 'on' : ''}" ${host && !src.locked ? `data-src="${k}"` : 'disabled style="opacity:.5"'} aria-label="${esc(src.name)}"></button></div>`; }).join('')}
    <label class="f">Optional rules</label>${Object.entries(OPTIONAL_RULES).map(([k, r]) => { const on = normalizeOptional(s.optional)[k]; return `<div class="toggle"><span><span class="small">${esc(r.name)}</span><div class="tiny muted">${esc(r.desc)}</div></span><button class="switch ${on ? 'on' : ''}" ${host ? `data-opt="${k}"` : 'disabled style="opacity:.5"'} aria-label="${esc(r.name)}"></button></div>`; }).join('')}</div>
  <div class="panel"><h3>🔗 Invite &amp; devices</h3><p class="small muted">Room code <b class="gold">${esc(st.code)}</b> lets your friend join an empty seat.</p>
    <div class="col"><button class="btn" id="invite">📤 Share invite link</button><button class="btn ghost" id="transfer">📲 Move my seat to another device</button>${host && st.players.p2 ? '<button class="btn ghost small" id="freeseat">Free seat 2 (let player 2 rejoin with the code)</button>' : ''}</div></div>
  ${host ? `<div class="panel"><h3>📚 Campaign reference (host only)</h3><p class="small muted">Paste or upload your own legally obtained notes for the adventure (for example, your summaries from the <i>Ghosts of Saltmarsh</i> book). The DM searches them every turn. They're stored only in this campaign and are never shown to the other player.</p>
    ${(refs || []).map(r => `<div class="li"><span class="grow"><b>${esc(r.title)}</b><div class="sub">${r.chunks} sections · ${Math.round(r.size / 1000)}k chars</div></span><button class="btn small ghost" data-delref="${esc(r.title)}">Remove</button></div>`).join('')}
    <div class="col" style="margin-top:8px"><button class="btn" id="addref">➕ Paste notes</button><label class="btn ghost">📄 Upload .txt / .md file<input type="file" id="reffile" accept=".txt,.md,text/plain,text/markdown" hidden></label></div></div>` : ''}
  <div class="panel"><h3>💾 Save &amp; backup</h3><p class="small muted">Progress saves automatically after every action. A backup file lets you restore the whole campaign later.</p><div class="col"><button class="btn" id="export">⬇️ Download campaign backup</button>${host ? '<button class="btn red" id="delete">🗑️ Delete campaign permanently</button>' : ''}<button class="btn ghost" id="leave">← Leave to the docks (you can resume later)</button></div></div>
  <div class="panel"><h3>🤖 AI usage today</h3><p class="small">${u.calls || 0} / ${u.maxCalls || '?'} DM calls · about $${(u.cost || 0).toFixed(3)} of $${u.budget ?? '?'} daily budget${st.mockAI ? ' · <b>offline demo DM (no AI costs)</b>' : ''}</p><p class="tiny muted">Limits are set by whoever deployed the server (wrangler.toml).</p></div>
  <div class="panel"><h3>ℹ️ About</h3><p class="tiny muted">Ghosts of Saltmarsh AI Dungeon Master — fan-made software for personal play. Rules content from the System Reference Document 5.1 by Wizards of the Coast LLC, licensed under CC-BY-4.0. Dungeons &amp; Dragons and Ghosts of Saltmarsh are trademarks of Wizards of the Coast; this project is not affiliated with or endorsed by them. No adventure text is included: the DM improvises from an original summary plus any notes you provide. All art and music are procedurally generated.</p><p class="tiny muted">Server: ${esc(workerUrl())}</p></div>`;
  const $ = s => el.querySelector(s);
  $('#ts').oninput = e => setPref('textSize', +e.target.value);
  $('#ts').onchange = () => draw();
  $('#reduced').onclick = () => { setPref('reduced', !p.reduced); draw(); };
  $('#beginner').onclick = () => { setPref('beginner', !(p.beginner !== false)); draw(); };
  $('#mus').onchange = e => { setPref('music', +e.target.value); applyVolumes(); draw(); };
  $('#sfx').onchange = e => { setPref('sfx', +e.target.value); applyVolumes(); draw(); };
  $('#tts').onclick = () => { setPref('tts', !p.tts); draw(); };
  $('#voice')?.addEventListener('change', e => setPref('voice', e.target.value));
  $('#rate')?.addEventListener('change', e => setPref('ttsRate', +e.target.value));
  $('#testv')?.addEventListener('click', () => speak('The fog rolls in over Saltmarsh, and somewhere on the cliffs, a ghostly light flickers.'));
  el.querySelectorAll('[data-set]').forEach(b => b.onclick = () => A.send({ t: 'settings', settings: { [b.dataset.set]: b.dataset.v } }));
  $('#showDCs').onclick = () => A.send({ t: 'settings', settings: { showDCs: !s.showDCs } });
  el.querySelectorAll('[data-src]').forEach(b => b.onclick = () => A.send({ t: 'settings', settings: { sources: { [b.dataset.src]: !b.classList.contains('on') } } }));
  el.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => A.send({ t: 'settings', settings: { optional: { [b.dataset.opt]: !b.classList.contains('on') } } }));
  $('#invite').onclick = async () => { const url = inviteLink(st.code); try { if (navigator.share) await navigator.share({ title: 'Join my D&D campaign', text: `Room code ${st.code}`, url }); else { await navigator.clipboard.writeText(url); toast('Invite link copied'); } } catch {} };
  $('#transfer').onclick = () => { const link = transferLink(A.session); modal(`<h2>Move to another device</h2><p class="small">Open this secret link on your other phone or computer to continue as <b>${esc(A.me?.name || 'you')}</b>. Anyone with this link can play your character — don't share it.</p><textarea rows="4" readonly>${esc(link)}</textarea><button class="btn gold block" id="cp" style="margin-top:8px">Copy link</button>`).el.querySelector('#cp').onclick = () => navigator.clipboard.writeText(link).then(() => toast('Copied')); };
  $('#freeseat')?.addEventListener('click', async () => { if (await confirmBox('Free seat 2? Player 2 will be disconnected and can rejoin with the room code (their character is kept).', 'Free seat')) A.send({ t: 'free_seat' }); });
  $('#addref')?.addEventListener('click', async () => { const title = await promptBox('Title for these notes', { value: 'Campaign notes' }); if (!title) return; const text = await promptBox('Paste your notes', { multiline: true, placeholder: 'Chapter summaries, NPC lists, location descriptions…' }); if (text) A.send({ t: 'ref_add', title, text }); });
  $('#reffile')?.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 400000) return toast('File too large (400 KB max). Split it into parts.', 'err'); A.send({ t: 'ref_add', title: f.name.replace(/\.[^.]+$/, ''), text: await f.text() }); toast('Uploading notes…'); });
  el.querySelectorAll('[data-delref]').forEach(b => b.onclick = () => A.send({ t: 'ref_del', title: b.dataset.delref }));
  $('#export').onclick = async () => { try { const r = await fetch(`${workerUrl()}/api/campaign/${A.session.campaignId}/export?token=${encodeURIComponent(A.session.token)}`); if (!r.ok) throw new Error('Export failed'); const blob = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `saltmarsh-${st.code}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); toast('Backup downloaded'); } catch (e) { toast(e.message, 'err'); } };
  $('#delete')?.addEventListener('click', async () => { if (!(await confirmBox('Delete this campaign forever? This cannot be undone. Download a backup first if unsure.', 'Delete forever', true))) return; const typed = await promptBox(`Type the room code ${st.code} to confirm`); if (typed?.toUpperCase() !== st.code) return toast('Code didn\'t match — not deleted.'); const r = await fetch(`${workerUrl()}/api/campaign/${A.session.campaignId}/delete?token=${encodeURIComponent(A.session.token)}`, { method: 'POST' }); if (r.ok) { removeSession(A.session.campaignId); toast('Campaign deleted.'); window.dispatchEvent(new Event('saltmarsh:home')); } else toast('Delete failed', 'err'); });
  $('#leave').onclick = () => window.dispatchEvent(new Event('saltmarsh:home'));
}
