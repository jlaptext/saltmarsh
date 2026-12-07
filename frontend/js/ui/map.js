// Parchment region map that reveals locations as the party discovers them.
import { esc, modal, titleCase } from './dom.js';

let A, el, zoom = window.innerWidth < 600 ? 1.5 : 1;
export function mount(root, app) { A = app; el = root; draw(); }
export function update(root, app) { A = app; draw(); }
const GLYPH = { town: '🏘️', city: '🏰', tavern: '🍺', harbor: '⚓', building: '🏛️', dungeon: '💀', cave: '🕳️', lair: '🦎', island: '🏝️', wreck: '🚢', landmark: '🗼', mine: '⛏️', region: '', poi: '✦', temple: '⛪', ship: '⛵', shop: '🛒' };

function mapSVG() {
  const st = A.state; const locs = Object.entries(st.locations); const here = st.world.location;
  const top = locs.filter(([, l]) => !l.parent || l.type === 'region');
  const child = locs.filter(([, l]) => l.parent && l.type !== 'region');
  const W = 1000, H = 700;
  return `<svg viewBox="0 0 ${W} ${H}" width="${Math.round((el.clientWidth || 360) * zoom)}" xmlns="http://www.w3.org/2000/svg">
  <defs><filter id="rough"><feTurbulence type="fractalNoise" baseFrequency=".04" numOctaves="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="8"/></filter>
    <pattern id="marsh" width="18" height="12" patternUnits="userSpaceOnUse"><path d="M2 10q2-6 4 0M9 10q2-7 4 0" stroke="#6b7a3a" stroke-width="1.2" fill="none"/></pattern>
    <pattern id="waves" width="40" height="16" patternUnits="userSpaceOnUse"><path d="M0 8q5-5 10 0t10 0" stroke="#7d9aa0" stroke-width="1" fill="none" opacity=".6"/></pattern>
    <radialGradient id="vig" cx="50%" cy="50%" r="70%"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#3a2410" stop-opacity=".55"/></radialGradient>
    <linearGradient id="seaC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9b9a8"/><stop offset="1" stop-color="#8fa5a0"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#seaC)"/><rect width="${W}" height="${H}" fill="url(#waves)"/>
  <path filter="url(#rough)" d="M0 300 C120 280 220 330 320 340 C380 345 420 380 455 388 C500 392 540 360 600 375 C680 395 760 450 850 470 C920 485 960 520 1000 530 L1000 0 L0 0 Z" fill="#d9c592" stroke="#6b4a22" stroke-width="3"/>
  <path d="M0 300 C120 280 220 330 320 340 C380 345 420 380 455 388 C500 392 540 360 600 375 C680 395 760 450 850 470 C920 485 960 520 1000 530" fill="none" stroke="#5a7a80" stroke-width="10" opacity=".25"/>
  <ellipse cx="660" cy="230" rx="150" ry="80" fill="url(#marsh)" opacity=".9" filter="url(#rough)"/>
  <g fill="none" stroke="#8a6a3a" stroke-width="2">${[[500, 240], [530, 225], [560, 245], [470, 220]].map(([x, y]) => `<path d="M${x - 18} ${y + 10} L${x} ${y - 12} L${x + 18} ${y + 10}"/>`).join('')}</g>
  <g stroke="#7a5a2a" stroke-width="2.5" stroke-dasharray="7 6" fill="none" opacity=".75"><path d="M455 360 C560 300 700 160 820 120"/><path d="M455 360 C380 330 280 300 180 260"/></g>
  ${locs.filter(([, l]) => l.type === 'island').map(([, l]) => `<ellipse cx="${l.x}" cy="${l.y}" rx="38" ry="22" fill="#d9c592" stroke="#6b4a22" stroke-width="2.5" filter="url(#rough)"/>`).join('')}
  <g transform="translate(110 590)" opacity=".8"><circle r="44" fill="none" stroke="#6b4a22" stroke-width="2"/><path d="M0 -50 L8 0 L0 50 L-8 0Z" fill="#6b4a22"/><path d="M-50 0 L0 8 L50 0 L0 -8Z" fill="#8a6a3a"/><text y="-56" text-anchor="middle" font-family="Cinzel" font-size="16" fill="#5a3a12">N</text></g>
  <text x="560" y="640" font-family="IM Fell English, serif" font-style="italic" font-size="30" fill="#4a5a5a" opacity=".7">The Azure Sea</text>
  <g opacity=".45" transform="translate(800 610)"><path d="M0 0 q20 -30 40 0 q20 30 40 0 q10 -16 24 -10" stroke="#3a4a4a" stroke-width="5" fill="none"/><circle cx="104" cy="-12" r="3" fill="#3a4a4a"/></g>
  ${top.map(([k, l]) => l.type === 'region' ? `<g class="mapmark" data-loc="${k}"><text x="${l.x}" y="${l.y}" text-anchor="middle" font-family="IM Fell English" font-style="italic" font-size="30" fill="#4a3a1a" style="stroke:none" opacity=".85">${esc(l.name)}</text></g>` : marker(k, l, here, 1)).join('')}
  ${child.map(([k, l]) => marker(k, l, here, .55, zoom >= 2)).join('')}
  <rect width="${W}" height="${H}" fill="url(#vig)" pointer-events="none"/></svg>`;
}
function marker(k, l, here, s, label = true) {
  const isHere = k === here || (here && A.state.locations[here]?.parent === k);
  return `<g class="mapmark ${isHere ? 'here' : ''}" data-loc="${k}" transform="translate(${l.x} ${l.y}) scale(${s})">
    ${isHere ? '<circle class="pulse" r="18" fill="#c0453f" opacity=".5"/><circle r="22" fill="none" stroke="#c0453f" stroke-width="3"/>' : ''}
    <circle r="20" fill="${l.visited ? '#f3e6c4' : '#e7d6a8'}" stroke="#6b4a22" stroke-width="3"/><text y="8" text-anchor="middle" font-size="22" style="stroke:none">${GLYPH[l.type] || '✦'}</text>
    ${label ? `<text y="46" text-anchor="middle" style="font-size:24px">${esc(l.name)}</text>` : ''}</g>`;
}
function draw() {
  const st = A.state; const here = st.locations[st.world.location];
  el.innerHTML = `<div class="topbar"><span class="dot" id="conn"></span><div class="grow"><div class="loc">Map of the Coast</div><div class="sub">You are at ${esc(st.world.locationName)}</div></div><button class="btn small ghost" data-z="-1">−</button><button class="btn small ghost" data-z="1">+</button></div>
    <div class="mapwrap" id="mw">${mapSVG()}</div>
    <div class="panel" style="margin-top:10px"><h3>Known places</h3><div class="list">${Object.entries(st.locations).filter(([, l]) => l.type !== 'region').sort((a, b) => (b[1].visited - a[1].visited)).map(([k, l]) => `<button class="li" data-loc="${k}"><span style="width:26px;text-align:center">${GLYPH[l.type] || '✦'}</span><span class="grow" style="text-align:left"><b>${esc(l.name)}</b><div class="sub">${esc(l.desc || '')}</div></span><span class="tiny ${l.visited ? 'green' : 'muted'}">${k === st.world.location ? 'here' : l.visited ? 'visited' : 'heard of'}</span></button>`).join('')}</div></div>
    ${st.ship ? `<div class="panel"><h3>⛵ ${esc(st.ship.name)}</h3><p class="small">Hull ${st.ship.hp}/${st.ship.maxHp} · AC ${st.ship.ac} · Speed ${esc(st.ship.speed)}</p>${st.ship.crew?.length ? `<p class="small muted">Crew: ${st.ship.crew.map(esc).join(', ')}</p>` : ''}${st.ship.upgrades?.length ? `<p class="small muted">Upgrades: ${st.ship.upgrades.map(esc).join(', ')}</p>` : ''}</div>` : ''}`;
  el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { zoom = Math.max(1, Math.min(3, zoom + +b.dataset.z * 0.5)); draw(); });
  el.querySelectorAll('[data-loc]').forEach(b => b.onclick = () => { const l = st.locations[b.dataset.loc]; if (!l) return; modal(`<h2>${GLYPH[l.type] || ''} ${esc(l.name)}</h2><p class="small muted">${esc(titleCase(l.type))}${l.visited ? ' · visited' : ' · not yet visited'}</p><p>${esc(l.desc || '')}</p>${(l.notes || []).length ? `<ul class="small">${l.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}<button class="btn block ghost" data-close>Close</button>`); });
  if (zoom > 1 && here) { const mw = el.querySelector('#mw'); const svgW = (el.clientWidth || 360) * zoom; mw.scrollLeft = here.x / 1000 * svgW - mw.clientWidth / 2; mw.scrollTop = here.y / 700 * svgW * 0.7 - mw.clientHeight / 2; }
}
