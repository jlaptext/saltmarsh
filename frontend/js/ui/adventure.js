// Main gameplay screen: scene art, party strip, story feed, roll prompts, composer, and the tactical combat UI.
import { esc, md, toast, modal, ICONS, fmtMod, hpClass, titleCase } from './dom.js';
import { sceneSVG, timeOfDay, portraitHTML, npcSVG, enemySVG, dieSVG } from './art.js';
import { SPELLS, SCHOOL_COLORS } from '../rules/spells.js';
import { SKILL_NAMES, ABILITY_NAMES, CONDITIONS } from '../rules/data.js';
import { reachable, dist, GRID_W, GRID_H } from '../rules/combat.js';
import { castableSpells, slotsAvailable, resourcesMax, itemInfo, knowsManeuver, diceLeft, racialSpellResource } from '../rules/engine.js';
import { MANEUVERS } from '../rules/expansions.js';
import { prefs, setPref } from '../app.js';
import { openSheetModal } from './sheet.js';

let A, el, rendered = new Set(), lastSceneKey = '', ui = { mode: null, weaponId: null, spell: null, level: null, targets: [], opts: {} }, composerMode = 'action';

export function mount(root, app) {
  A = app; el = root; rendered = new Set(); lastSceneKey = '';
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc" id="loc"></div><div class="sub" id="locsub"></div></div><button class="btn small ghost" id="recapbtn" title="Previously on…">📖</button></div>
    <div class="scene" id="scene"></div><div class="party" id="party"></div>
    <div class="feed" id="feed"></div><div id="thinking"></div><div id="combat"></div>
    <div class="dock"><div id="await"></div><div id="rollreq" class="rollreq"></div><div class="sugs" id="sugs"></div>
      <div class="modes">${[['action', '⚔️ Do'], ['say', '💬 Say'], ['ooc', '❓ Ask DM'], ['private', '🤫 Secret']].map(([k, l]) => `<button data-mode="${k}" class="m-${k} ${composerMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="composer"><textarea id="msg" rows="1" maxlength="1200"></textarea><button class="send" id="send" aria-label="Send">${ICONS.send}</button></div></div>`;
  const ta = el.querySelector('#msg');
  setPlaceholder();
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); sendMsg(); } });
  el.querySelector('#send').onclick = sendMsg;
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { composerMode = b.dataset.mode; el.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b)); setPlaceholder(); ta.focus(); });
  el.querySelector('#recapbtn').onclick = () => { A.send({ t: 'recap' }); toast('Recalling your story…'); };
  el.querySelector('#scene').onclick = () => { const c = !prefs().sceneCollapsed; setPref('sceneCollapsed', c); el.querySelector('#scene').classList.toggle('collapsed', c); };
  update(root, app, [], false, true);
  scrollToEnd(true);
}
export function unmount() { el = null; }
function setPlaceholder() { const ta = el?.querySelector('#msg'); if (!ta) return; ta.placeholder = { action: 'What do you do?', say: 'What does your character say out loud?', ooc: 'Ask the DM a rules or table question…', private: 'Secret action or note only the DM sees…' }[composerMode]; }
function sendMsg() {
  const ta = el.querySelector('#msg'); const text = ta.value.trim(); if (!text) return;
  A.send({ t: 'act', mode: composerMode, text }); ta.value = ''; ta.style.height = 'auto';
  if (composerMode === 'ooc' || composerMode === 'private') { composerMode = 'action'; el.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === 'action')); setPlaceholder(); }
}
export function scrollToEnd(instant) { requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: instant ? 'auto' : 'smooth' })); }
export function onError(msg) { if (/turn|action|reach|range|slot|movement|target/i.test(msg)) { ui.mode = null; drawCombat(); } }

export function update(root, app, fresh = [], focused, initial) {
  A = app; if (!el) return; const st = app.state; const w = st.world;
  const tod = w.timeOfDay || timeOfDay(w.hour);
  el.querySelector('#loc').textContent = w.locationName || 'Saltmarsh';
  el.querySelector('#locsub').textContent = `Day ${w.day} · ${String(w.hour).padStart(2, '0')}:${String(w.minute || 0).padStart(2, '0')} · ${w.weather || ''}`;
  const sceneKey = [st.combat ? 'combat' : w.scene, tod, w.weather, w.locationName, st.environment?.underwater].join('|');
  const sc = el.querySelector('#scene');
  if (st.combat) sc.classList.add('hidden'); else sc.classList.remove('hidden');
  if (sceneKey !== lastSceneKey && !st.combat) { lastSceneKey = sceneKey; sc.innerHTML = sceneSVG(st.environment?.underwater ? 'underwater' : w.scene, tod, w.weather, { anim: !prefs().reduced }) + `<div class="cap"><b>${esc(w.locationName || '')}</b><span class="tod">${esc(w.chapter || '')}</span></div>`; sc.classList.toggle('collapsed', !!prefs().sceneCollapsed); }
  drawParty(); drawCombat(); drawFeed(fresh, initial); drawDock();
  const th = el.querySelector('#thinking');
  th.innerHTML = st.busy ? `<div class="thinking">${ICONS.quill}<span>${esc(st.busyLabel || 'The Dungeon Master is thinking…')}</span></div>` : st.dmError ? `<div class="sys err">The DM stumbled: ${esc(st.dmError)} <button class="btn small" id="retry" style="margin-left:6px">Retry</button></div>` : '';
  th.querySelector('#retry')?.addEventListener('click', () => A.send({ t: 'proceed' }));
  if (fresh.length) scrollToEnd();
}

// ------------------------------------------------------------ party strip
function drawParty() {
  const st = A.state; const box = el.querySelector('#party'); const turn = st.combat?.turn?.id;
  const cards = ['p1', 'p2'].filter(p => st.characters[p]).map(p => { const c = st.characters[p]; const pct = Math.max(0, c.hp.cur / c.hp.max * 100);
    return `<button class="pcard ${p === st.you ? 'me' : ''} ${turn === p ? 'turn' : ''}" data-pc="${p}"><div class="portrait">${portraitHTML(c.portrait, c.name)}</div><div class="grow" style="min-width:0;text-align:left"><div class="nm">${esc(c.name)}${c.inspiration ? ' 🌟' : ''}</div><div class="tiny muted">HP ${c.hp.cur}/${c.hp.max}${c.hp.temp ? ` +${c.hp.temp}` : ''} · AC ${A.dOf(p)?.ac ?? '?'}</div><div class="hpbar"><i class="${hpClass(c.hp.cur, c.hp.max)}" style="width:${pct}%"></i></div>${c.conditions?.length || c.dead ? `<div class="conds">${c.dead ? '<span class="cond">dead</span>' : ''}${c.conditions.map(x => `<span class="cond">${esc(x)}</span>`).join('')}</div>` : ''}</div>${!st.online?.[p] ? '<span class="offline dot off" title="offline"></span>' : ''}</button>`; });
  for (const c of st.companions.filter(c => c.active)) cards.push(`<div class="pcard" style="min-width:120px;flex:.6"><div class="portrait sm">${npcSVG(c.name)}</div><div class="grow"><div class="nm">${esc(c.name)}</div><div class="hpbar"><i class="${hpClass(c.hp, c.maxHp)}" style="width:${c.hp / c.maxHp * 100}%"></i></div></div></div>`);
  if (st.ship) cards.push(`<div class="pcard" style="min-width:120px;flex:.6"><div class="portrait sm" style="display:grid;place-items:center">⛵</div><div class="grow"><div class="nm">${esc(st.ship.name)}</div><div class="hpbar"><i class="${hpClass(st.ship.hp, st.ship.maxHp)}" style="width:${st.ship.hp / st.ship.maxHp * 100}%"></i></div></div></div>`);
  box.innerHTML = cards.join('');
  box.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => openSheetModal(A, b.dataset.pc));
}

// ------------------------------------------------------------ feed
function entryHTML(e) {
  const st = A.state; const d = e.data || {}; const mine = e.actor === st.you;
  switch (e.kind) {
    case 'dm': {
      const sp = (d.speakers || []).length ? `<div class="speakers">${d.speakers.map(n => `<div class="portrait sm">${npcSVG(n)}</div>`).join('')}<span>${d.speakers.map(esc).join(', ')}</span></div>` : '';
      const body = String(d.text).length > 160 ? md(d.text).replace('<p>', '<p class="first">') : md(d.text);
      return `<div class="parch dm ${d.private ? 'private' : ''}">${d.private || e.vis !== 'all' ? '<div class="tagline">🤫 Only you see this</div>' : ''}${sp}${body}</div>`;
    }
    case 'player': { const ch = st.characters[e.actor]; return `<div class="say ${mine ? 'mine' : ''} mode-${esc(d.mode)}"><div class="who">${ch ? `<span class="portrait sm" style="width:18px;height:18px">${portraitHTML(ch.portrait)}</span>` : ''}${esc(d.name || A.nameOf(e.actor))}${d.mode === 'ooc' ? ' · asks the DM' : d.mode === 'private' ? ' · secret' : d.mode === 'say' ? ' says' : ''}</div><div class="txt">${esc(d.text)}</div></div>`; }
    case 'roll': {
      if (d.abilitySets) return `<div class="rollcard"><div class="die">${dieSVG(6, '6', { size: 36 })}</div><div class="lab"><b>${esc(d.label)}</b>${d.abilitySets.map(s => `<span class="gold">${s.total}</span>`).join(' · ')}</div></div>`;
      const sides = d.sides || 20; const val = d.kept ?? d.total;
      const res = d.hit !== undefined ? `<span class="res ${d.hit ? 'ok' : 'no'}">${d.crit ? 'CRIT' : d.hit ? 'HIT' : 'MISS'}</span>` : d.success !== undefined && d.success !== null ? `<span class="res ${d.success ? 'ok' : 'no'}">${d.success ? 'SUCCESS' : 'FAIL'}</span>` : d.heal != null ? `<span class="res ok">+${d.heal} HP</span>` : '';
      const who = d.npc ? '' : A.nameOf(e.actor);
      return `<div class="rollcard ${d.crit ? 'crit' : ''} ${d.fumble ? 'fumble' : ''}"><div class="die">${dieSVG(sides, val, { size: 38 })}</div><div class="lab"><b>${esc(who ? who + ': ' : '')}${esc(d.label || 'Roll')}${res}</b><span class="muted">${d.d20 ? `d20 ${d.d20.join(' / ')}${d.mode && d.mode !== 'normal' ? ` (${d.mode})` : ''} ${fmtMod(d.mod || 0)}` : d.dice ? d.dice.map(x => x.value).join(' + ') : ''}${d.vs != null ? ` vs AC ${d.vs}` : d.dc && d.showDC ? ` vs DC ${d.dc}` : ''}${d.damage != null ? ` · ${d.damage} dmg` : ''}${d.auto ? ' · auto-rolled' : ''}</span></div><div class="tot">${esc(d.total)}</div></div>`;
    }
    case 'system': { const cls = d.error ? 'err' : d.quest ? 'quest' : d.big ? 'big' : d.dmg ? 'dmg' : d.heal ? 'heal' : ''; return `<div class="sys ${cls}">${d.icon ? esc(d.icon) + ' ' : ''}${esc(d.text)}</div>`; }
    case 'combat': return `<div class="cline ${d.big ? 'big' : ''} ${d.turn ? 'turn' : ''} ${d.dmg ? 'dmg' : ''}">${esc(d.text).replace(/(\d+) damage/, '<b>$1 damage</b>').replace(/for (\d+) /, 'for <b>$1</b> ')}</div>`;
    case 'ooc': return `<div class="ooc"><b>DM (out of character):</b> ${md(d.text)}</div>`;
    case 'recap': return `<div class="recap"><h4>📖 PREVIOUSLY ON YOUR ADVENTURE…</h4>${md(d.text)}</div>`;
    default: return '';
  }
}
function drawFeed(fresh, initial) {
  const feed = el.querySelector('#feed');
  const list = initial ? A.log : fresh;
  if (initial) { feed.innerHTML = `<button class="btn small ghost loadmore" id="more">Load earlier</button>`; feed.querySelector('#more').onclick = () => A.send({ t: 'history', before: A.log[0]?.id }); if (A.noMoreHistory) feed.querySelector('#more').remove(); }
  const html = [];
  for (const e of list) { if (rendered.has(e.id) || e.kind === 'chat') continue; if (e.data?.quiet && e.kind !== 'dm') continue; rendered.add(e.id); const h = entryHTML(e); if (h) html.push(`<div class="entry" data-id="${e.id}">${h}</div>`); }
  feed.insertAdjacentHTML('beforeend', html.join(''));
  const items = feed.querySelectorAll('.entry'); if (items.length > 220) for (let i = 0; i < items.length - 220; i++) items[i].remove();
}
export function onHistory(older) {
  if (!el) return; const feed = el.querySelector('#feed'); const more = feed.querySelector('#more');
  const html = older.filter(e => e.kind !== 'chat' && !(e.data?.quiet && e.kind !== 'dm')).map(e => { rendered.add(e.id); return `<div class="entry" data-id="${e.id}">${entryHTML(e)}</div>`; }).join('');
  const h0 = document.body.scrollHeight; more.insertAdjacentHTML('afterend', html); window.scrollBy(0, document.body.scrollHeight - h0);
  if (!older.length) { more.remove(); toast('That\'s the beginning of your story.'); }
}

// ------------------------------------------------------------ dock: awaiting, rolls, suggestions
function drawDock() {
  const st = A.state; const me = A.me;
  const aw = el.querySelector('#await'); const rr = el.querySelector('#rollreq'); const sg = el.querySelector('#sugs');
  const pend = st.pendingActions || [];
  let ah = '';
  if (st.awaiting?.players?.length && !st.combat) ah = `<span>${esc(st.awaiting.prompt || 'Waiting for')}:</span>${st.awaiting.players.map(p => `<span class="who ${pend.some(a => a.player === p) ? 'done' : ''}">${esc(A.nameOf(p))}${p === st.you ? ' (you)' : ''}</span>`).join('')}${st.awaiting.mode === 'agree' ? '<span class="tiny">— decide together</span>' : ''}`;
  const myPend = pend.filter(a => a.player === st.you);
  if (myPend.length && !st.busy) ah += `<span class="tiny gold">Your action is queued…</span>${st.awaiting?.mode === 'each' ? '<button class="btn small ghost" id="proceed">Don\'t wait</button>' : ''}`;
  aw.innerHTML = ah ? `<div class="awaiting">${ah}</div>` : '';
  aw.querySelector('#proceed')?.addEventListener('click', () => A.send({ t: 'proceed' }));
  const mine = (st.pendingRolls || []).filter(r => r.player === st.you); const theirs = (st.pendingRolls || []).filter(r => r.player !== st.you);
  const label = r => r.type === 'skill' ? `${SKILL_NAMES[r.skill] || titleCase(r.skill)} check` : r.type === 'save' ? `${ABILITY_NAMES[r.ability] || ''} saving throw` : r.type === 'ability' ? `${ABILITY_NAMES[r.ability] || ''} check` : r.type === 'attack' ? 'Attack roll' : `Roll ${r.dice || ''}`;
  rr.innerHTML = mine.map(r => `<button class="rollbtn" data-roll="${esc(r.id)}"><span style="font-size:1.6rem">🎲</span><span class="grow">Roll ${esc(label(r))}${r.advantage && r.advantage !== 'none' ? ` (${esc(r.advantage)})` : ''}<small>${esc(r.reason || '')}${r.dc ? ` · DC ${r.dc}` : ''}</small></span></button>`).join('')
    + (mine.length && (me?.inspiration || me?.bardicDie) ? `<div class="row wrap tiny">${me.inspiration ? `<label class="chip"><input type="checkbox" id="useinsp"> Spend Inspiration (advantage)</label>` : ''}${me.bardicDie ? `<label class="chip"><input type="checkbox" id="usebard"> Add Bardic ${esc(me.bardicDie)}</label>` : ''}</div>` : '')
    + (me && diceLeft(me) ? mine.map(r => { const mv = (me.maneuvers || []).find(k => (MANEUVERS[k].skills || []).includes(r.skill) && r.type === 'skill'); return mv ? `<label class="chip tiny"><input type="checkbox" data-mvroll="${esc(r.id)}" value="${mv}"> ${esc(MANEUVERS[mv].name)}: add a superiority die</label>` : ''; }).join('') : '')
    + theirs.map(r => `<div class="awaiting"><span class="who">${esc(A.nameOf(r.player))}</span> must roll ${esc(label(r))}${!st.online?.[r.player] ? ' <button class="btn small ghost" data-autoroll>Roll for them</button>' : ''}</div>`).join('');
  rr.querySelectorAll('[data-roll]').forEach(b => b.onclick = () => { const mvBox = rr.querySelector(`[data-mvroll="${CSS.escape(b.dataset.roll)}"]`); A.send({ t: 'roll', id: b.dataset.roll, useInspiration: rr.querySelector('#useinsp')?.checked, useBardic: rr.querySelector('#usebard')?.checked, maneuver: mvBox?.checked ? mvBox.value : undefined }); b.disabled = true; });
  rr.querySelectorAll('[data-autoroll]').forEach(b => b.onclick = () => A.send({ t: 'proceed' }));
  const sugs = st.combat ? [] : (st.suggestions || []);
  const base = !st.combat ? ['🔍 Investigate', '💬 Talk', '🧭 Explore', '🛌 Rest'] : [];
  sg.innerHTML = [...sugs.map(s => `<button class="chip" data-sug="${esc(s)}">${esc(s)}</button>`), ...base.filter(() => !sugs.length).map(s => `<button class="chip" data-sug="${esc(s.replace(/^\S+\s/, ''))}">${esc(s)}</button>`), `<button class="chip" id="freeroll">🎲 Dice</button>`].join('');
  sg.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => { const ta = el.querySelector('#msg'); ta.value = b.dataset.sug.match(/^I /) ? b.dataset.sug : 'I ' + b.dataset.sug.charAt(0).toLowerCase() + b.dataset.sug.slice(1); composerMode = 'action'; el.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === 'action')); ta.focus(); ta.dispatchEvent(new Event('input')); });
  sg.querySelector('#freeroll').onclick = freeRollModal;
}
function freeRollModal() {
  const m = modal(`<h2>Roll dice</h2><p class="small muted">Rolls are made fairly by the server and shown to everyone.</p><div class="grid3">${[4, 6, 8, 10, 12, 20, 100].map(s => `<button class="btn" data-d="${s}">${dieSVG(s, s, { size: 34 })} d${s}</button>`).join('')}</div><label class="f">Custom expression</label><div class="row"><input id="expr" type="text" placeholder="e.g. 2d6+3"><button class="btn gold" id="rollx">Roll</button></div>`);
  m.el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { A.send({ t: 'free_roll', expr: '1d' + b.dataset.d }); m.close(); });
  m.el.querySelector('#rollx').onclick = () => { A.send({ t: 'free_roll', expr: m.el.querySelector('#expr').value || '1d20' }); m.close(); };
}

// ------------------------------------------------------------ combat
function clientCombatState() {
  const st = A.state; const cb = st.combat;
  const combatants = {}; for (const [id, c] of Object.entries(cb.combatants)) combatants[id] = c.kind === 'enemy' ? { ...c, hp: c.status === 'down' || c.dead ? 0 : 1, maxHp: 1, traits: [] } : { ...c };
  return { combat: { ...cb, combatants }, characters: st.characters, environment: st.environment };
}
function tokenPortrait(c) { if (c.kind === 'pc') { const ch = A.state.characters[c.ref]; return portraitHTML(ch?.portrait, ch?.name); } if (c.kind === 'ally') return npcSVG(c.name); return enemySVG(c.type, c.name); }
function hpPctOf(c) { if (c.kind === 'pc') { const ch = A.state.characters[c.ref]; return ch ? ch.hp.cur / ch.hp.max * 100 : 0; } if (c.kind === 'ally') return c.hp / c.maxHp * 100; return c.hpPct ?? 100; }
function isDownC(c) { if (c.kind === 'pc') { const ch = A.state.characters[c.ref]; return !ch || ch.dead || ch.hp.cur <= 0; } return c.dead || c.fled || c.status === 'down' || (c.kind === 'ally' && c.hp <= 0); }

function drawCombat() {
  const box = el?.querySelector('#combat'); if (!box) return; const st = A.state; const cb = st.combat;
  if (!cb) { box.innerHTML = ''; ui.mode = null; return; }
  if (cb.phase === 'initiative') {
    const mineToRoll = (cb.pendingInit || []).includes(st.you);
    box.innerHTML = `<div class="panel center"><h3 style="justify-content:center">⚔️ Roll for initiative!</h3><p class="small muted">Enemies: ${Object.values(cb.combatants).filter(c => c.kind === 'enemy').map(c => esc(c.name)).join(', ')}</p>${mineToRoll ? '<button class="rollbtn" id="initroll" style="justify-content:center"><span style="font-size:1.6rem">🎲</span> Roll Initiative</button>' : `<p class="small">Waiting for ${(cb.pendingInit || []).map(p => esc(A.nameOf(p))).join(', ')}…</p><button class="btn small ghost" id="initgo">Start without them</button>`}</div>`;
    if (mineToRoll && A.me && knowsManeuver(A.me, 'ambush') && diceLeft(A.me)) box.querySelector('#initroll').insertAdjacentHTML('afterend', '<label class="chip" style="margin-top:6px"><input type="checkbox" id="ambush"> Ambush: add a superiority die</label>');
    box.querySelector('#initroll')?.addEventListener('click', () => A.send({ t: 'init_roll', ambush: !!box.querySelector('#ambush')?.checked }));
    box.querySelector('#initgo')?.addEventListener('click', () => A.send({ t: 'proceed' }));
    return;
  }
  const myTurn = cb.turn?.id === st.you && A.me && A.me.hp.cur > 0; const T = cb.turn || {};
  const order = cb.order.map(id => cb.combatants[id]).filter(Boolean);
  const me = cb.combatants[st.you];
  let reach = {};
  if (myTurn && ui.mode === 'move' && me) reach = reachable(clientCombatState(), me, T.moveLeft);
  const targetable = c => { if (!ui.mode || isDownC(c) && ui.mode !== 'spell') return false; if (['attack', 'grapple', 'shove'].includes(ui.mode)) return c.kind === 'enemy'; if (ui.mode === 'help' || ui.mode === 'item' || ui.mode === 'lay' || ui.mode === 'inspire' || ui.mode === 'stabilize' || ui.mode === 'rally' || ui.mode === 'bait' || ui.mode === 'cmd_ally') return c.kind !== 'enemy' && c.id !== (ui.mode === 'item' || ui.mode === 'lay' || ui.mode === 'stabilize' || ui.mode === 'help' || ui.mode === 'inspire' ? null : A.you); if (ui.mode === 'feint' || ui.mode === 'toss' || ui.mode === 'cmd_foe') return c.kind === 'enemy'; if (ui.mode === 'spell') return true; if (ui.mode === 'breath') return c.kind === 'enemy'; return false; };
  const cells = []; for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) { const t = cb.grid.cells[x + ',' + y] || ''; const occ = Object.values(cb.combatants).some(c => c.x === x && c.y === y && !c.fled && !(c.kind === 'enemy' && c.dead)); const r = reach[x + ',' + y] && !occ; cells.push(`<div class="cell ${t} ${r ? 'reach' : ''} ${ui.mode === 'teleport' && me && dist(me, { x, y }) <= 30 && !t.includes('wall') ? 'reach' : ''}" data-x="${x}" data-y="${y}"></div>`); }
  const tokens = Object.values(cb.combatants).filter(c => !c.fled && !(c.kind === 'enemy' && c.dead && false)).map(c => { const pct = hpPctOf(c); return `<div class="token ${c.kind === 'pc' ? '' : c.kind} ${cb.turn?.id === c.id ? 'cur' : ''} ${isDownC(c) ? 'down' : ''} ${targetable(c) ? 'targetable' : ''} ${ui.targets.includes(c.id) ? 'sel' : ''}" data-id="${c.id}" style="left:${c.x / GRID_W * 100}%;top:${c.y / GRID_H * 100}%"><div class="t">${tokenPortrait(c)}<div class="hp"><i class="${pct > 60 ? '' : pct > 30 ? 'mid' : 'low'}" style="width:${pct}%"></i></div></div></div>`; }).join('');
  const econ = myTurn ? `<div class="econ"><span class="${T.actionUsed && !(T.attacksLeft > 0) ? 'used' : ''}">Action${T.attacksLeft > 0 ? ` (${T.attacksLeft} attack${T.attacksLeft > 1 ? 's' : ''} left)` : ''}</span><span class="${T.bonusUsed ? 'used' : ''}">Bonus</span><span class="${me?.reactionUsed ? 'used' : ''}">Reaction</span><span class="${T.moveLeft <= 0 ? 'used' : ''}">Move ${T.moveLeft}/${T.speed} ft</span></div>` : '';
  const hint = ui.mode ? `<div class="hint">${{ move: '👣 Tap a green square to move.' + (A.me && knowsManeuver(A.me, 'evasive_footwork') && diceLeft(A.me) ? ` <label class="chip" style="margin-left:6px"><input type="checkbox" id="evasive" ${ui.opts.evasive ? 'checked' : ''}> Evasive Footwork</label>` : ''), attack: '🎯 Tap an enemy to attack.', spell: `✨ ${esc(SPELLS[ui.spell]?.n)}: tap target${ui.max > 1 ? `s (up to ${ui.max})` : ''}.`, help: '🤝 Tap the ally you are helping.', item: '🧪 Tap who receives the item (yourself or adjacent ally).', teleport: '🌫️ Tap a square within 30 ft.', grapple: '✊ Tap an adjacent enemy.', shove: '🫸 Tap an adjacent enemy.', lay: '✋ Tap an adjacent ally (or yourself).', inspire: '🎵 Tap your companion.', breath: '🐉 Tap enemies within 15 ft, then confirm.', stabilize: '🩹 Tap a dying ally next to you.', feint: '🤺 Tap an adjacent enemy to feint.', rally: '📣 Tap your companion to rally.', bait: '🔄 Tap an adjacent companion to swap places.', toss: '🪓 Tap an enemy to throw at.', cmd_ally: '🎺 Tap the companion who will strike.', cmd_foe: '🎺 Now tap the enemy they strike.' }[ui.mode] || ''}<span class="grow"></span>${ui.max > 1 || ui.mode === 'breath' ? `<button class="btn small gold" id="confirmt" ${ui.targets.length ? '' : 'disabled'}>Confirm (${ui.targets.length})</button>` : ''}<button class="btn small ghost" id="cancelmode">Cancel</button></div>` : '';
  const ch = A.me; const d = A.d;
  const hasFeature = (() => { if (!ch) return false; const r = resourcesMax(ch); return !!(r.second_wind || r.action_surge || r.rage || r.ki || r.lay_on_hands || r.breath_weapon || r.bardic_inspiration || r.channel_divinity || r.superiority_dice) || d?.attacks.some(a => a.light && a.equipped && !a.ranged); })();
  const castable = ch ? castableSpells(ch) : { cantrips: [], leveled: [] };
  const bar = myTurn ? `${econ}<div class="actbar">
      <button class="primary ${ui.mode === 'attack' ? 'on' : ''}" data-a="attack"><span class="ic">⚔️</span>Attack</button>
      <button data-a="cast" ${castable.cantrips.length + castable.leveled.length ? '' : 'disabled'}><span class="ic">✨</span>Cast</button>
      <button class="${ui.mode === 'move' ? 'on' : ''}" data-a="move" ${T.moveLeft > 0 ? '' : 'disabled'}><span class="ic">👣</span>Move</button>
      <button data-a="feature" ${hasFeature ? '' : 'disabled'}><span class="ic">🔥</span>Ability</button>
      <button data-a="dash"><span class="ic">💨</span>Dash</button><button data-a="dodge"><span class="ic">🛡️</span>Dodge</button>
      <button data-a="more"><span class="ic">⋯</span>More</button><button class="end" data-a="end_turn"><span class="ic">⏭️</span>End Turn</button></div>
      ${ui.mode === 'attack' ? attackOptions() : ''}` : `<div class="hint">${cb.turn ? `⏳ ${esc(A.nameOf(cb.turn.id) || cb.combatants[cb.turn.id]?.name)}'s turn.` : ''} You can still Say something or Ask the DM below.</div>`;
  box.innerHTML = `<div class="initbar">${order.map(c => `<div class="itok ${cb.turn?.id === c.id ? 'cur' : ''} ${isDownC(c) ? 'down' : ''}"><div class="portrait sm">${tokenPortrait(c)}</div><span>${esc(c.kind === 'pc' ? A.nameOf(c.ref) : c.name)}</span></div>`).join('')}<div class="itok"><div class="portrait sm" style="display:grid;place-items:center;font:700 .8rem var(--font-head)">R${cb.round}</div><span>Round</span></div></div>
    <div class="gridwrap"><div class="bgrid ${ui.mode === 'move' || ui.mode === 'teleport' ? 'moving' : ''}">${cells.join('')}${tokens}</div></div>${hint}${bar}`;
  bindCombat(box, myTurn);
}
function attackOptions() {
  const ch = A.me; const d = A.d; const weapons = d.attacks.filter(a => a.equipped || a.key === 'unarmed');
  const slots = slotsAvailable(ch); const smiteLv = Object.entries(slots).filter(([, n]) => n > 0).map(([l]) => +l);
  return `<div class="panel" style="padding:8px"><div class="row wrap">${weapons.map(w => `<button class="chip ${ui.weaponId === w.id ? 'on' : ''}" data-w="${w.id}">${esc(w.name)} ${fmtMod(w.toHit)} · ${esc(w.dmg)}${w.dmgMod ? fmtMod(w.dmgMod) : ''}</button>`).join('')}</div>
    <div class="row wrap" style="margin-top:6px">${ch.cls === 'paladin' && ch.level >= 2 && smiteLv.length ? `<label class="chip">Smite on hit <select id="smite" style="width:auto;padding:2px 6px;margin-left:4px"><option value="">no</option>${smiteLv.map(l => `<option value="${l}" ${ui.opts.smite == l ? 'selected' : ''}>L${l}</option>`).join('')}</select></label>` : ''}
    ${ch.cls === 'barbarian' && ch.level >= 2 ? `<label class="chip"><input type="checkbox" id="reckless" ${ui.opts.reckless ? 'checked' : ''}> Reckless</label>` : ''}
    ${ch.cls === 'monk' && ch.level >= 5 ? `<label class="chip"><input type="checkbox" id="stun" ${ui.opts.stun ? 'checked' : ''}> Stunning Strike (1 ki)</label>` : ''}</div>
    ${maneuverOptions(ch, d)}</div>`;
}
function maneuverOptions(ch, d) {
  if (!d.superiority?.count) return '';
  const left = diceLeft(ch); const onHit = d.maneuvers.filter(k => ['onHit', 'preAttack'].includes(MANEUVERS[k].use));
  return `<div style="margin-top:6px"><div class="tiny muted">Superiority dice: ${left}/${d.superiority.count} ${d.superiority.die} · one maneuver per attack</div><div class="row wrap" style="margin-top:4px">
    ${onHit.map(k => `<button class="chip ${ui.opts.maneuver === k ? 'on' : ''} ${left ? '' : 'dis'}" data-mvopt="${k}" title="${esc(MANEUVERS[k].desc)}">${esc(MANEUVERS[k].name)}</button>`).join('')}
    ${d.maneuvers.includes('precision_attack') ? `<label class="chip"><input type="checkbox" id="precision" ${ui.opts.precision ? 'checked' : ''} ${left ? '' : 'disabled'}> Precision if needed</label>` : ''}</div></div>`;
}
function bindCombat(box, myTurn) {
  const cb = A.state.combat; const me = cb.combatants[A.you];
  box.querySelector('#cancelmode')?.addEventListener('click', () => { ui = { ...ui, mode: null, targets: [] }; drawCombat(); });
  box.querySelector('#confirmt')?.addEventListener('click', () => { if (ui.mode === 'breath') A.send({ t: 'combat', action: { type: 'feature', key: 'breath_weapon', targets: ui.targets } }); else A.send({ t: 'combat', action: { type: 'cast', spell: ui.spell, level: ui.level, targets: ui.targets } }); ui = { ...ui, mode: null, targets: [] }; });
  box.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { ui.weaponId = b.dataset.w; drawCombat(); });
  box.querySelector('#smite')?.addEventListener('change', e => ui.opts.smite = e.target.value);
  box.querySelector('#reckless')?.addEventListener('change', e => ui.opts.reckless = e.target.checked);
  box.querySelector('#stun')?.addEventListener('change', e => ui.opts.stun = e.target.checked);
  box.querySelectorAll('[data-mvopt]').forEach(b => b.onclick = () => { ui.opts.maneuver = ui.opts.maneuver === b.dataset.mvopt ? null : b.dataset.mvopt; drawCombat(); });
  box.querySelector('#precision')?.addEventListener('change', e => ui.opts.precision = e.target.checked);
  box.querySelector('#evasive')?.addEventListener('change', e => ui.opts.evasive = e.target.checked);
  box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'attack') { ui.mode = ui.mode === 'attack' ? null : 'attack'; ui.weaponId = ui.weaponId || A.d.attacks.find(x => x.equipped && x.key !== 'unarmed')?.id || 'unarmed'; drawCombat(); }
    else if (a === 'move') { ui.mode = ui.mode === 'move' ? null : 'move'; drawCombat(); }
    else if (a === 'cast') spellPicker();
    else if (a === 'feature') featurePicker();
    else if (a === 'more') morePicker();
    else if (a === 'end_turn') { ui = { ...ui, mode: null, targets: [] }; A.send({ t: 'combat', action: { type: 'end_turn' } }); }
    else A.send({ t: 'combat', action: { type: a } });
  });
  box.querySelectorAll('.cell').forEach(c => c.onclick = () => {
    const x = +c.dataset.x, y = +c.dataset.y;
    if (ui.mode === 'move' && c.classList.contains('reach')) { A.send({ t: 'combat', action: { type: 'move', x, y, evasive: !!ui.opts.evasive } }); ui.mode = null; ui.opts.evasive = false; }
    else if (ui.mode === 'teleport' && c.classList.contains('reach')) { A.send({ t: 'combat', action: { type: 'cast', spell: ui.spell, level: ui.level, x, y } }); ui.mode = null; }
  });
  box.querySelectorAll('.token').forEach(t => t.onclick = e => {
    e.stopPropagation(); const id = t.dataset.id; const c = cb.combatants[id];
    if (!myTurn || !ui.mode) { if (id === A.you && myTurn) { ui.mode = 'move'; drawCombat(); return; } return tokenInfo(c); }
    if (!t.classList.contains('targetable')) return;
    if (ui.mode === 'attack') { A.send({ t: 'combat', action: { type: 'attack', weaponId: ui.weaponId, target: id, smite: ui.opts.smite ? +ui.opts.smite : undefined, reckless: ui.opts.reckless, stun: ui.opts.stun, maneuver: ui.opts.maneuver || undefined, precision: !!ui.opts.precision } }); ui.opts.maneuver = null; }
    else if (ui.mode === 'feint') A.send({ t: 'combat', action: { type: 'feature', key: 'feint', target: id } });
    else if (ui.mode === 'rally') A.send({ t: 'combat', action: { type: 'feature', key: 'rally', target: id } });
    else if (ui.mode === 'bait') A.send({ t: 'combat', action: { type: 'feature', key: 'bait_and_switch', target: id, who: ui.opts.baitWho || 'me' } });
    else if (ui.mode === 'toss') A.send({ t: 'combat', action: { type: 'feature', key: 'quick_toss', target: id } });
    else if (ui.mode === 'cmd_ally') { ui.cmdAlly = id; ui.mode = 'cmd_foe'; drawCombat(); return; }
    else if (ui.mode === 'cmd_foe') A.send({ t: 'combat', action: { type: 'feature', key: 'commanders_strike', target: ui.cmdAlly, enemy: id } });
    else if (ui.mode === 'help') A.send({ t: 'combat', action: { type: 'help', target: id } });
    else if (ui.mode === 'grapple' || ui.mode === 'shove') A.send({ t: 'combat', action: { type: ui.mode, target: id, mode: ui.opts.shoveMode || 'prone' } });
    else if (ui.mode === 'item') A.send({ t: 'combat', action: { type: 'item', itemId: ui.itemId, target: id } });
    else if (ui.mode === 'lay') A.send({ t: 'combat', action: { type: 'feature', key: 'lay_on_hands', target: id, amount: ui.amount } });
    else if (ui.mode === 'inspire') A.send({ t: 'combat', action: { type: 'feature', key: 'bardic_inspiration', target: id } });
    else if (ui.mode === 'stabilize') A.send({ t: 'combat', action: { type: 'stabilize', target: id } });
    else if (ui.mode === 'spell' || ui.mode === 'breath') {
      if ((ui.max || 1) <= 1 && ui.mode === 'spell') { A.send({ t: 'combat', action: { type: 'cast', spell: ui.spell, level: ui.level, targets: [id] } }); ui.mode = null; ui.targets = []; return; }
      ui.targets = ui.targets.includes(id) ? ui.targets.filter(x => x !== id) : ui.targets.length < (ui.max || 4) ? [...ui.targets, id] : ui.targets; drawCombat(); return;
    }
    if (ui.mode !== 'attack') ui.mode = null; else setTimeout(drawCombat, 0);
  });
}
function tokenInfo(c) {
  if (c.kind === 'pc') return openSheetModal(A, c.ref);
  const conds = c.conditions || [];
  modal(`<div class="row"><div class="portrait lg">${tokenPortrait(c)}</div><div><h2 style="margin:0">${esc(c.name)}</h2><div class="small muted">${esc(titleCase(c.type || ''))}${c.kind === 'ally' ? ` · HP ${c.hp}/${c.maxHp} · AC ${c.ac}` : ` · ${c.status === 'down' ? 'defeated' : c.status === 'bloodied' ? 'bloodied (below half HP)' : 'unhurt or lightly wounded'}`}</div></div></div>${conds.length ? `<p>${conds.map(x => `<span class="cond" title="${esc(CONDITIONS[x] || '')}">${esc(x)}</span>`).join(' ')}</p><p class="small muted">${conds.map(x => `<b>${esc(x)}:</b> ${esc(CONDITIONS[x] || '')}`).join('<br>')}</p>` : ''}<button class="btn block ghost" data-close style="margin-top:10px">Close</button>`);
}
function spellPicker() {
  const ch = A.me; const c = castableSpells(ch); const slots = slotsAvailable(ch); const maxSlot = Math.max(0, ...Object.entries(slots).filter(([, n]) => n > 0).map(([l]) => +l));
  const rows = [...c.cantrips, ...c.leveled].filter(k => ['a', 'ba'].includes(SPELLS[k].ct)).map(k => { const s = SPELLS[k]; const rr = racialSpellResource(ch, k); const rrLeft = rr ? (resourcesMax(ch)[rr.resource]?.max || 0) - (ch.resources?.[rr.resource] || 0) : 0; const ok = s.l === 0 || maxSlot >= s.l || rrLeft > 0; return `<button class="spell" style="--sc:${SCHOOL_COLORS[s.school]};${ok ? '' : 'opacity:.4'}" data-sp="${k}" ${ok ? '' : 'disabled'}><span class="grow"><span class="nm">${esc(s.n)}</span> <span class="tiny muted">${s.l ? 'Lvl ' + s.l : 'Cantrip'}${s.ct === 'ba' ? ' · bonus action' : ''}${s.c ? ' · conc.' : ''}</span><div class="sub">${esc(s.desc)}</div></span></button>`; }).join('');
  const m = modal(`<h2>Cast a spell</h2><div class="row wrap small" style="margin-bottom:8px">${Object.entries(slots).map(([l, n]) => `<span class="chip">L${l}: ${n} left</span>`).join('') || '<span class="muted">No spell slots</span>'}</div>${rows || '<p class="muted">No combat spells ready.</p>'}`);
  m.el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => {
    const k = b.dataset.sp; const s = SPELLS[k]; const avail = Object.entries(slots).filter(([l, n]) => n > 0 && +l >= s.l).map(([l]) => +l);
    const go = level => { m.close(); startSpell(k, level); };
    if (s.l > 0 && avail.length > 1) m.set(`<h2>${esc(s.n)}</h2><p class="small muted">Choose a slot level (higher levels make many spells stronger).</p><div class="row wrap">${avail.map(l => `<button class="btn" data-lv="${l}">Level ${l}</button>`).join('')}</div>`), m.el.querySelectorAll('[data-lv]').forEach(x => x.onclick = () => go(+x.dataset.lv));
    else go(avail[0] || 0);
  });
}
function startSpell(k, level) {
  const s = SPELLS[k]; const m = s.m;
  if (!m || m.self || (m.buff && m.self) || (m.temp && m.self)) { A.send({ t: 'combat', action: { type: 'cast', spell: k, level, targets: [A.you] } }); return; }
  if (m.teleport) { ui = { ...ui, mode: 'teleport', spell: k, level, targets: [] }; drawCombat(); return; }
  const max = m.area || m.targets || (m.rays ? m.rays + Math.max(0, (level || s.l) - s.l) : m.beams ? 4 : m.auto ? 3 + Math.max(0, (level || s.l) - s.l) : 1);
  ui = { ...ui, mode: 'spell', spell: k, level, targets: [], max }; drawCombat();
}
function featurePicker() {
  const ch = A.me; const r = resourcesMax(ch); const left = k => r[k] ? r[k].max - (ch.resources?.[k] || 0) : 0; const d = A.d;
  const opts = [];
  if (r.second_wind) opts.push(['second_wind', '💨 Second Wind', `Bonus action: heal 1d10+${ch.level}`, left('second_wind')]);
  if (r.action_surge) opts.push(['action_surge', '🔥 Action Surge', 'Take an extra action', left('action_surge')]);
  if (r.rage) opts.push(['rage', '😤 Rage', 'Bonus action: damage bonus & resistance', left('rage')]);
  if (r.ki) { opts.push(['flurry', '👊 Flurry of Blows', '1 ki: two bonus unarmed strikes (after attacking)', left('ki')]); opts.push(['patient_defense', '🧘 Patient Defense', '1 ki: Dodge as bonus action', left('ki')]); opts.push(['step_of_wind', '🌬️ Step of the Wind', '1 ki: Dash + Disengage', left('ki')]); }
  if (ch.cls === 'monk') opts.push(['bonus_unarmed', '🥋 Martial Arts strike', 'Bonus unarmed strike after attacking', 1]);
  if (d.attacks.filter(a => a.light && a.equipped && !a.ranged).length >= 2 || (d.attacks.filter(a => a.light && a.equipped && !a.ranged).length && d.attacks.filter(a => a.equipped && !a.ranged && a.key !== 'unarmed').length >= 2)) opts.push(['offhand', '🗡️ Off-hand attack', 'Bonus action attack with your other light weapon', 1]);
  if (r.lay_on_hands) opts.push(['lay_on_hands', '✋ Lay on Hands', `Heal from your pool (${left('lay_on_hands')} HP left)`, left('lay_on_hands')]);
  if (r.breath_weapon) opts.push(['breath_weapon', '🐉 Breath Weapon', 'Exhale energy at nearby foes', left('breath_weapon')]);
  if (r.bardic_inspiration) opts.push(['bardic_inspiration', '🎵 Bardic Inspiration', `Give your companion a ${r.bardic_inspiration.die}`, left('bardic_inspiration')]);
  const sdl = diceLeft(ch);
  if (knowsManeuver(ch, 'feinting_attack')) opts.push(['mv_feint', '🤺 Feinting Attack', 'Bonus action: advantage + die damage on your next attack', sdl]);
  if (knowsManeuver(ch, 'rally')) opts.push(['mv_rally', '📣 Rally', 'Bonus action: companion gains temp HP', sdl]);
  if (knowsManeuver(ch, 'commanders_strike')) opts.push(['mv_cmd', "🎺 Commander's Strike", 'Give up an attack + bonus action: companion attacks with their reaction', sdl]);
  if (knowsManeuver(ch, 'bait_and_switch')) opts.push(['mv_bait', '🔄 Bait and Switch', 'Spend 5 ft to swap with an adjacent companion; +die AC', sdl]);
  if (knowsManeuver(ch, 'quick_toss')) opts.push(['mv_toss', '🪓 Quick Toss', 'Bonus action: thrown weapon attack + die damage', sdl]);
  if (r.channel_divinity) { opts.push(['turn_undead', '✨ Turn Undead', 'Channel Divinity', left('channel_divinity')]); if (ch.subclass === 'life') opts.push(['preserve_life', '💖 Preserve Life', 'Channel Divinity: heal allies', left('channel_divinity')]); if (ch.subclass === 'devotion') opts.push(['sacred_weapon', '⚔️ Sacred Weapon', 'Channel Divinity: +CHA to hit', left('channel_divinity')]); }
  if (ch.subclass === 'berserker') opts.push(['frenzy', '🪓 Frenzy attack', 'While raging: bonus melee attack', 1]);
  const m = modal(`<h2>Class & race abilities</h2><div class="list">${opts.map(([k, n, dsc, l]) => `<button class="li" data-f="${k}" ${l > 0 ? '' : 'disabled style="opacity:.4"'}><span class="grow" style="text-align:left"><b>${n}</b><div class="sub">${esc(dsc)}</div></span><span class="tiny muted">${l > 0 ? (l > 50 ? '' : l + ' left') : 'spent'}</span></button>`).join('')}</div>`);
  m.el.querySelectorAll('[data-f]').forEach(b => b.onclick = async () => {
    const k = b.dataset.f; m.close();
    if (['flurry', 'frenzy', 'bonus_unarmed', 'offhand'].includes(k)) { const enemies = Object.values(A.state.combat.combatants).filter(c => c.kind === 'enemy' && !isDownC(c)); const meC = A.state.combat.combatants[A.you]; const t = enemies.sort((a, b) => dist(meC, a) - dist(meC, b))[0]; if (!t) return; if (k === 'offhand') { const w = A.d.attacks.filter(a => a.light && a.equipped && !a.ranged); A.send({ t: 'combat', action: { type: 'offhand', weaponId: (w[1] || w[0]).id, target: t.id } }); } else if (k === 'bonus_unarmed') A.send({ t: 'combat', action: { type: 'bonus_unarmed', weaponId: 'unarmed', target: t.id } }); else A.send({ t: 'combat', action: { type: 'feature', key: k, target: t.id, weaponId: A.d.attacks.find(a => a.equipped && !a.ranged)?.id } }); return; }
    if (k.startsWith('mv_')) { const mode = { mv_feint: 'feint', mv_rally: 'rally', mv_cmd: 'cmd_ally', mv_bait: 'bait', mv_toss: 'toss' }[k]; if (k === 'mv_bait') ui.opts.baitWho = confirm('Give the AC bonus to yourself? (Cancel = give it to your companion)') ? 'me' : 'ally'; ui = { ...ui, mode, targets: [] }; drawCombat(); return; }
    if (k === 'lay_on_hands') { const amt = prompt('How many HP to restore?', '5'); if (!amt) return; ui = { ...ui, mode: 'lay', amount: +amt }; drawCombat(); return; }
    if (k === 'bardic_inspiration') { ui = { ...ui, mode: 'inspire' }; drawCombat(); return; }
    if (k === 'breath_weapon') { ui = { ...ui, mode: 'breath', targets: [], max: 4 }; drawCombat(); return; }
    A.send({ t: 'combat', action: { type: 'feature', key: k } });
  });
}
function morePicker() {
  const ch = A.me; const potions = ch.inventory.filter(i => itemInfo(i).use?.heal || itemInfo(i).use?.effect); const prone = ch.conditions.includes('prone'); const held = ch.conditions.some(c => ['grappled', 'restrained'].includes(c));
  const opts = [['disengage', '🏃 Disengage', 'Move without provoking opportunity attacks'], ['hide', '🫥 Hide', 'Stealth check to become hidden'], ['help', '🤝 Help', 'Give an ally advantage on their next attack'], ['grapple', '✊ Grapple', 'Athletics contest; target can\'t move'], ['shove', '🫸 Shove prone', 'Athletics contest; knock target prone'], ['shovepush', '↗️ Shove away', 'Push target 5 ft'], ['stabilize', '🩹 Stabilize', 'Medicine DC 10 on a dying ally']];
  if (prone) opts.unshift(['stand', '🧍 Stand up', 'Costs half your movement']);
  if (held) opts.unshift(['escape', '🔓 Escape grapple', 'Athletics or Acrobatics check']);
  if (ch.cls === 'rogue' && ch.level >= 2) opts.push(['cdash', '💨 Cunning Dash', 'Bonus action Dash'], ['cdis', '🏃 Cunning Disengage', 'Bonus action Disengage'], ['chide', '🫥 Cunning Hide', 'Bonus action Hide']);
  potions.forEach(p => opts.push(['item:' + p.id, '🧪 ' + itemInfo(p).name, `Use (${p.qty} left)`]));
  opts.push(['free', '✍️ Something creative', 'Describe it in the box below and send as "Do"']);
  const m = modal(`<h2>More actions</h2><div class="list">${opts.map(([k, n, d]) => `<button class="li" data-m="${k}"><span class="grow" style="text-align:left"><b>${n}</b><div class="sub">${esc(d)}</div></span></button>`).join('')}</div>`);
  m.el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const k = b.dataset.m; m.close();
    if (k.startsWith('item:')) { ui = { ...ui, mode: 'item', itemId: k.slice(5) }; drawCombat(); return; }
    if (['help', 'grapple', 'shove', 'stabilize'].includes(k)) { ui = { ...ui, mode: k, opts: { ...ui.opts, shoveMode: 'prone' } }; drawCombat(); return; }
    if (k === 'shovepush') { ui = { ...ui, mode: 'shove', opts: { ...ui.opts, shoveMode: 'push' } }; drawCombat(); return; }
    if (k === 'cdash') return A.send({ t: 'combat', action: { type: 'dash', bonus: true } });
    if (k === 'cdis') return A.send({ t: 'combat', action: { type: 'disengage', bonus: true } });
    if (k === 'chide') return A.send({ t: 'combat', action: { type: 'hide', bonus: true } });
    if (k === 'free') { const ta = el.querySelector('#msg'); ta.focus(); ta.placeholder = 'e.g. "I swing from the rigging and kick the pirate overboard"'; return; }
    A.send({ t: 'combat', action: { type: k } });
  });
}
export function floater(targetId, text, cls = '') {
  const tok = el?.querySelector(`.token[data-id="${CSS.escape(targetId)}"]`); if (!tok) return;
  const f = document.createElement('div'); f.className = 'floater ' + cls; f.textContent = typeof text === 'number' ? '-' + text : text; f.style.left = '20%'; f.style.top = '0';
  tok.appendChild(f); setTimeout(() => f.remove(), 1500);
}
