// Spells & abilities: slots, cantrips, known/prepared lists, casting outside combat, preparing spells.
import { esc, modal, toast, fmtMod, promptBox } from './dom.js';
import { SPELLS, SCHOOL_COLORS, spellsForClass } from '../rules/spells.js';
import { CLASSES } from '../rules/data.js';
import { castableSpells, slotsAvailable, spellcasting, domainSpells, resourcesMax, racialSpellResource } from '../rules/engine.js';
import { glossary } from './sheet.js';

let A, el;
export function mount(root, app) { A = app; el = root; draw(); }
export function update(root, app, fresh, focused) { A = app; if (!focused) draw(); }
const castLabel = ct => ({ a: '1 action', ba: '1 bonus action', r: '1 reaction', '1m': '1 minute', '10m': '10 minutes', '1h': '1 hour' }[ct] || ct);

function draw() {
  const ch = A.me; if (!ch) return; const d = A.d; const sc = d.spell; const cls = CLASSES[ch.cls]; const c = castableSpells(ch); const avail = slotsAvailable(ch);
  const row = k => { const s = SPELLS[k]; return `<button class="spell" style="--sc:${SCHOOL_COLORS[s.school]}" data-sp="${k}"><span class="grow"><span class="nm">${esc(s.n)}</span> <span class="tiny muted">${s.school}${s.c ? ' · concentration' : ''}${s.ritual ? ' · ritual' : ''}</span><div class="sub">${esc(s.desc)}</div></span></button>`; };
  const res = d.resources;
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc">Spells &amp; Abilities</div><div class="sub">${sc ? `Spellcasting: ${sc.ability.toUpperCase()}` : 'Your class powers'}</div></div></div>
    ${sc ? `<div class="grid3"><button class="stat" data-g="spell_dc"><div class="v">${sc.dc}</div><div class="k">Spell save DC</div></button><button class="stat" data-g="spell_attack"><div class="v">${fmtMod(sc.attack)}</div><div class="k">Spell attack</div></button><button class="stat" data-g="slots"><div class="v">${Object.values(avail).reduce((a, b) => a + b, 0)}</div><div class="k">Slots left</div></button></div>
      <div class="panel" style="margin-top:10px"><h3 data-g="slots">Spell slots ⓘ</h3>${sc.pact ? `<div class="row small">Pact slots (level ${sc.pact.level}): ${Array.from({ length: sc.pact.count }, (_, i) => `<span class="pip ${i < sc.pact.count - (ch.pactUsed || 0) ? 'full' : ''}"></span>`).join(' ')} <span class="muted">· short rest</span></div>` : sc.slots.map((n, i) => `<div class="row small" style="padding:3px 0"><span style="width:60px">Level ${i + 1}</span>${Array.from({ length: n }, (_, j) => `<span class="pip ${j < n - (ch.slotsUsed?.[i + 1] || 0) ? 'full' : ''}"></span>`).join(' ')}</div>`).join('') || '<p class="small muted">No slots yet.</p>'}</div>` : ''}
    ${c.cantrips.length ? `<div class="lvlhead" data-g="cantrip">CANTRIPS ⓘ</div>${c.cantrips.map(row).join('')}` : ''}
    ${c.leveled.length ? [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(l => c.leveled.some(k => SPELLS[k].l === l)).map(l => `<div class="lvlhead">LEVEL ${l}</div>${c.leveled.filter(k => SPELLS[k].l === l).map(row).join('')}`).join('') : ''}
    ${cls.prepared && sc?.maxLevel ? `<button class="btn block" id="prep" style="margin-top:12px">📖 Change prepared spells (${ch.spells.prepared.length}/${sc.prepared})</button>` : ''}
    ${cls.spellbook ? `<p class="small muted">Spellbook: ${ch.spells.known.map(k => SPELLS[k]?.n).join(', ')}</p>` : ''}
    ${!sc && !c.cantrips.length ? `<div class="panel"><p class="muted">${esc(cls.name)}s don't cast spells${cls.caster === 'half' ? ' until level 2' : ''}. Your abilities are below.</p></div>` : ''}
    <div class="panel" style="margin-top:12px"><h3>🔥 Class &amp; race abilities</h3><div class="list">${Object.entries(res).map(([k, r]) => `<div class="li"><span class="grow"><b>${esc(r.name)}</b><div class="sub">${r.max > 30 ? '' : `${r.max - (ch.resources?.[k] || 0)}/${r.max} · `}recharges on ${r.recharge} rest</div></span></div>`).join('') || '<p class="small muted">None yet.</p>'}</div>
      <div class="small" style="margin-top:6px">${d.features.map(f => `<details style="padding:4px 0"><summary><b>${esc(f.name)}</b></summary><p class="small" style="margin:4px 0">${esc(f.desc)}</p></details>`).join('')}</div></div>`;
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => glossary(b.dataset.g));
  el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => spellModal(b.dataset.sp));
  el.querySelector('#prep')?.addEventListener('click', prepareModal);
}

function spellModal(k) {
  const s = SPELLS[k]; const ch = A.me; const avail = slotsAvailable(ch); const inCombat = A.state.combat?.phase === 'active';
  const levels = s.l === 0 ? [] : Object.entries(avail).filter(([l, n]) => n > 0 && +l >= s.l).map(([l]) => +l);
  const needsTarget = s.m?.heal || (s.m?.buff && !s.m.self) || s.m?.cure || s.m?.stabilize || s.m?.revive;
  const rres = racialSpellResource(ch, k); const rr = rres ? resourcesMax(ch)[rres.resource] : null; const rrLeft = rr ? rr.max - (ch.resources?.[rres.resource] || 0) : 0;
  const m = modal(`<h2>${esc(s.n)}</h2><p class="small muted">${s.l ? 'Level ' + s.l : 'Cantrip'} ${esc(s.school)} · ${castLabel(s.ct)} · ${s.rng === 0 ? 'Self' : s.rng === 5 ? 'Touch' : s.rng + ' ft'} · ${esc(s.dur)}</p><p>${esc(s.desc)}</p>
    ${s.c ? '<p class="small gold" data-g="concentration">Concentration — casting another concentration spell ends this one. ⓘ</p>' : ''}
    ${inCombat ? '<p class="small">In combat, cast from the ✨ Cast button on your turn.</p>' : `
      ${levels.length > 1 ? `<label class="f">Slot level</label><div class="seg">${levels.map((l, i) => `<button class="${i === 0 ? 'on' : ''}" data-lv="${l}">Level ${l}</button>`).join('')}</div>` : ''}
      ${needsTarget && A.partner ? `<label class="f">Target</label><div class="seg"><button class="on" data-tg="${A.you}">Me</button><button data-tg="${A.partnerId}">${esc(A.partner.name)}</button></div>` : ''}
      <label class="f">Details for the DM (optional)</label><input id="note" type="text" placeholder="e.g. on the locked chest">
      <div class="col" style="margin-top:10px">${rres ? `<p class="small gold">${esc(rr.name)}: ${rrLeft}/${rr.max} left (long rest). ${esc(rres.note || '')}${ch.glamourForm ? ' Form: ' + esc(ch.glamourForm) : ''}</p>` : ''}${rres && rrLeft > 0 ? `<button class="btn gold" id="castracial">✨ Cast with ${esc(rr.name)}</button>` : ''}${s.l === 0 || levels.length ? `<button class="btn ${rres ? '' : 'gold'}" id="cast">✨ Cast ${esc(s.n)}${rres ? ' with a spell slot' : ''}</button>` : rres ? '' : '<p class="small red">No spell slots left for this spell.</p>'}${s.ritual ? '<button class="btn" id="ritual">Cast as a ritual (no slot, +10 min)</button>' : ''}</div>`}`);
  let level = levels[0], target = needsTarget ? A.you : null;
  m.el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { level = +b.dataset.lv; m.el.querySelectorAll('[data-lv]').forEach(x => x.classList.toggle('on', x === b)); });
  m.el.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { target = b.dataset.tg; m.el.querySelectorAll('[data-tg]').forEach(x => x.classList.toggle('on', x === b)); });
  m.el.querySelector('[data-g]')?.addEventListener('click', () => glossary('concentration'));
  m.el.querySelector('#cast')?.addEventListener('click', () => { A.send({ t: 'cast', spell: k, level, target, useRacial: false, note: m.el.querySelector('#note').value }); m.close(); });
  m.el.querySelector('#castracial')?.addEventListener('click', () => { A.send({ t: 'cast', spell: k, useRacial: true, target, note: m.el.querySelector('#note').value }); m.close(); });
  m.el.querySelector('#ritual')?.addEventListener('click', () => { A.send({ t: 'cast', spell: k, ritual: true, target, note: m.el.querySelector('#note').value }); m.close(); });
}

function prepareModal() {
  const ch = A.me; const sc = spellcasting(ch); const cls = CLASSES[ch.cls]; const dom = domainSpells(ch);
  const pool = (cls.spellbook ? ch.spells.known : spellsForClass(ch.cls)).filter(k => SPELLS[k].l >= 1 && SPELLS[k].l <= sc.maxLevel && !dom.includes(k));
  let sel = [...ch.spells.prepared];
  const m = modal('', { onMount: api => api.el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const k = b.dataset.p; if (sel.includes(k)) sel = sel.filter(x => x !== k); else if (sel.length < sc.prepared) sel.push(k); else return toast(`You can prepare ${sc.prepared} spells.`); render(); }) });
  const render = () => { m.set(`<h2>Prepare spells (${sel.length}/${sc.prepared})</h2><p class="small muted">Normally done after a long rest. ${dom.length ? 'Always prepared: ' + dom.map(k => SPELLS[k].n).join(', ') : ''}</p>${pool.map(k => `<button class="chip ${sel.includes(k) ? 'on' : ''}" data-p="${k}" style="margin:3px">${esc(SPELLS[k].n)} <span class="tiny">L${SPELLS[k].l}</span></button>`).join('')}<button class="btn gold block" id="psave" style="margin-top:12px">Save</button>`); m.el.querySelector('#psave').onclick = () => { A.send({ t: 'prepare', list: sel }); m.close(); }; };
  render();
}
