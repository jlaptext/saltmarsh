// Animated dice overlay for roll results coming from the server (results are never generated client-side).
import { dieSVG } from './art.js';
import { esc, fmtMod } from './dom.js';
import { sfx } from './audio.js';

const queue = []; let showing = false;
const reduced = () => document.body.classList.contains('reduced');

export function showRoll(r, { name = '' } = {}) { queue.push({ r, name }); if (!showing) next(); }
function next() {
  const item = queue.shift(); if (!item) { showing = false; return; } showing = true;
  const { r, name } = item; const layer = document.createElement('div'); layer.className = 'dicelayer';
  const sides = r.sides || 20;
  let dice = [];
  if (r.d20) dice = r.d20.map((v, i) => ({ v, sides: 20, dropped: r.d20.length > 1 && v !== r.kept && !(r.d20.indexOf(r.kept) !== i && false) }));
  else if (r.abilitySets) dice = r.abilitySets.slice(0, 6).map(s => ({ v: s.total, sides: 6 }));
  else if (r.dice) dice = r.dice.slice(0, 6).map(d => ({ v: d.value, sides: d.sides }));
  if (r.d20 && r.d20.length === 2) { const keepIdx = r.mode === 'dis' ? (r.d20[0] <= r.d20[1] ? 0 : 1) : (r.d20[0] >= r.d20[1] ? 0 : 1); dice.forEach((d, i) => d.dropped = i !== keepIdx); }
  const crit = r.crit || (r.d20 && r.kept === 20), fumble = r.fumble || (r.d20 && r.kept === 1);
  let verdict = '';
  if (r.hit !== undefined) verdict = r.crit ? '<div class="verdict crit">CRITICAL HIT!</div>' : r.hit ? '<div class="verdict ok">HIT</div>' : '<div class="verdict no">MISS</div>';
  else if (r.success !== undefined && r.success !== null) verdict = crit ? `<div class="verdict crit">NATURAL 20!</div>` : r.success ? '<div class="verdict ok">SUCCESS</div>' : '<div class="verdict no">FAILURE</div>';
  else if (crit) verdict = '<div class="verdict crit">NATURAL 20!</div>'; else if (fumble) verdict = '<div class="verdict no">NATURAL 1</div>';
  const modTxt = r.d20 ? `${r.kept} ${fmtMod(r.mod || 0).replace(/^([+-])/, '$1 ')}` : '';
  layer.innerHTML = `<div class="dicebox"><div class="lbl">${esc(name ? name + ' — ' : '')}${esc(r.label || 'Roll')}${r.mode && r.mode !== 'normal' ? ` <span class="gold">(${r.mode === 'adv' ? 'advantage' : 'disadvantage'})</span>` : ''}</div>
    <div class="dice">${dice.map(d => `<div class="die3d tumble ${d.dropped ? 'drop' : ''} ${crit && !d.dropped ? 'crit' : ''} ${fumble && !d.dropped ? 'fumble' : ''}" data-s="${d.sides}" data-v="${d.v}">${dieSVG(d.sides, '?', { size: dice.length > 2 ? 60 : 86 })}</div>`).join('')}</div>
    ${r.d20 ? `<div class="math">${esc(modTxt)}${r.vs != null ? ` vs AC ${r.vs}` : r.dc && r.showDC ? ` vs DC ${r.dc}` : ''}</div>` : ''}
    <div class="total">${esc(r.heal != null && !r.d20 ? '+' + r.total : r.total ?? '')}</div>${verdict}
    ${r.notes?.length ? `<div class="tiny muted">${esc(r.notes.join(' • '))}</div>` : ''}<div class="tiny muted">tap to dismiss</div></div>`;
  document.body.appendChild(layer); sfx.dice();
  const els = [...layer.querySelectorAll('.die3d')]; const spin = reduced() ? 0 : 850; const t0 = performance.now();
  const totalEl = layer.querySelector('.total'); const finalTotal = totalEl.textContent; if (spin) totalEl.style.opacity = '0';
  const tick = () => {
    const el = performance.now() - t0;
    els.forEach(e => { const s = +e.dataset.s; e.innerHTML = dieSVG(s, el < spin ? 1 + Math.floor(Math.random() * s) : e.dataset.v, { size: els.length > 2 ? 60 : 86 }); });
    if (el < spin) requestAnimationFrame(tick); else { totalEl.style.opacity = '1'; totalEl.textContent = finalTotal; if (crit) sfx.crit(); else if (fumble) sfx.fumble(); }
  };
  requestAnimationFrame(tick);
  let done = false; const finish = () => { if (done) return; done = true; layer.style.transition = 'opacity .25s'; layer.style.opacity = '0'; setTimeout(() => { layer.remove(); next(); }, 260); };
  layer.addEventListener('click', finish); setTimeout(finish, spin + (queue.length ? 1200 : 2400));
}
