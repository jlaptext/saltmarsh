// Original procedural SVG artwork: scenes, portraits, crests, item icons, dice.
import { esc } from './dom.js';

let gid = 0; const uidg = p => p + (++gid);
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function prng(seed) { let s = seed || 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

const SKIES = {
  dawn: ['#3b2f54', '#c8706a', '#f2b37a'], day: ['#6d8fa0', '#a9c0c4', '#dfe3d6'], dusk: ['#1f2246', '#7a3f62', '#e0884f'], night: ['#03070e', '#0b1a2b', '#1d3446'],
};
export function timeOfDay(hour) { return hour < 5 ? 'night' : hour < 8 ? 'dawn' : hour < 18 ? 'day' : hour < 21 ? 'dusk' : 'night'; }

// ---------------------------------------------------------------- Scenes
export function sceneSVG(scene = 'town', tod = 'day', weather = '', { w = 400, h = 160, anim = true } = {}) {
  const id = uidg('s'); const sky = SKIES[tod] || SKIES.day; const r = prng(hash(scene + tod));
  const night = tod === 'night'; const dark = night || tod === 'dusk';
  const A = anim ? '' : ' style="animation:none"';
  const wv = (y, amp, col, op = 1, cls = 'wave-anim') => { let d = `M-40 ${y}`; for (let x = -40; x <= w + 40; x += 40) d += ` q10 ${-amp} 20 0 t20 0`; return `<path class="${anim ? cls : ''}" d="${d} V${h} H-40 Z" fill="${col}" opacity="${op}"/>`; };
  let defs = `<linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".6" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
    <radialGradient id="${id}glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#0d2533' : '#2d6070'}"/><stop offset="1" stop-color="${night ? '#050d14' : '#163846'}"/></linearGradient>`;
  let g = `<rect width="${w}" height="${h}" fill="url(#${id}sky)"/>`;
  const stars = () => { let s = ''; for (let i = 0; i < 40; i++) s += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h * .55).toFixed(1)}" r="${(r() * 1.1 + .2).toFixed(2)}" fill="#fff" opacity="${(r() * .7 + .2).toFixed(2)}"/>`; return s; };
  const moonSun = () => night ? `<circle cx="${w * .8}" cy="34" r="16" fill="#e9e4cf"/><circle cx="${w * .8 + 6}" cy="30" r="14" fill="${sky[0]}" opacity=".35"/>` : tod === 'day' ? `<circle cx="${w * .78}" cy="38" r="40" fill="#fff" opacity=".18"/><circle cx="${w * .78}" cy="38" r="15" fill="#fff8e0" opacity=".7"/>` : `<circle cx="${w * .7}" cy="${h * .62}" r="26" fill="#ffcf80" opacity=".85"/>`;
  const fogLayer = (y, op) => `<g class="${anim ? 'fog-anim' : ''}"><ellipse cx="${w * .3}" cy="${y}" rx="${w * .5}" ry="14" fill="#dfe6e3" opacity="${op}"/><ellipse cx="${w * .8}" cy="${y + 8}" rx="${w * .45}" ry="12" fill="#dfe6e3" opacity="${op * .8}"/></g>`;
  const outdoors = !['tavern', 'cave', 'dungeon', 'temple', 'underwater'].includes(scene);
  if (outdoors) { if (night) g += stars(); g += moonSun(); }
  const roofs = (base, col, lit = true, n = 11) => { let s = ''; let x = -5; while (x < w + 10) { const bw = 22 + r() * 26, bh = 22 + r() * 30; const peak = r() > .35; s += `<path d="M${x} ${base} V${base - bh} ${peak ? `L${x + bw / 2} ${base - bh - 12 - r() * 8} L${x + bw} ${base - bh}` : `H${x + bw}`} V${base} Z" fill="${col}"/>`; if (r() > .5) s += `<rect x="${x + bw * .7}" y="${base - bh - 16}" width="4" height="10" fill="${col}"/>`; if (lit && dark) for (let k = 0; k < 2; k++) if (r() > .4) s += `<rect class="${anim ? 'flicker' : ''}" x="${x + 4 + r() * (bw - 10)}" y="${base - bh + 6 + r() * (bh - 14)}" width="4" height="5" fill="#ffc861"/>`; x += bw + 2; } return s; };
  const boat = (x, y, s = 1, col = '#1a1410') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 0 Q0 10 22 0 L18 -4 H-18 Z" fill="${col}"/><rect x="-1" y="-34" width="2" height="30" fill="${col}"/><path d="M1 -32 L16 -8 H1 Z" fill="${col}" opacity=".85"/><path d="M-1 -30 L-12 -8 H-1 Z" fill="${col}" opacity=".7"/></g>`;
  switch (scene) {
    case 'tavern': {
      g = `<rect width="${w}" height="${h}" fill="#2a1a10"/><rect width="${w}" height="${h}" fill="url(#${id}warm)"/>`;
      defs += `<radialGradient id="${id}warm" cx="35%" cy="55%" r="70%"><stop offset="0" stop-color="#8a4f22"/><stop offset="1" stop-color="#1a0f08"/></radialGradient>`;
      g += `<rect x="${w * .62}" y="22" width="70" height="56" rx="4" fill="${night ? '#0b1a2b' : '#7d9aa3'}" stroke="#3a2414" stroke-width="5"/><path d="M${w * .62 + 35} 22 v56 M${w * .62} 50 h70" stroke="#3a2414" stroke-width="4"/>`;
      for (let x = 0; x < w; x += 80) g += `<rect x="${x}" y="0" width="12" height="${h}" fill="#3a2414" opacity=".8"/>`;
      g += `<rect x="0" y="10" width="${w}" height="10" fill="#4a2e18"/>`;
      for (let i = 0; i < 3; i++) { const lx = 60 + i * 120; g += `<line x1="${lx}" y1="20" x2="${lx}" y2="44" stroke="#1a0f08" stroke-width="2"/><circle cx="${lx}" cy="50" r="30" fill="url(#${id}glow)" class="${anim ? 'flicker' : ''}"/><rect x="${lx - 6}" y="44" width="12" height="14" rx="3" fill="#ffcf6a"/>`; }
      g += `<rect x="0" y="${h - 46}" width="${w}" height="46" fill="#3d2414"/><rect x="0" y="${h - 50}" width="${w}" height="8" fill="#5a3820"/>`;
      for (let i = 0; i < 9; i++) { const bx = 20 + i * 18 + r() * 6; const bh = 14 + r() * 10; g += `<rect x="${bx}" y="${h - 50 - bh}" width="7" height="${bh}" rx="2" fill="${['#2f5d3a', '#6b2a2a', '#3a4a6b', '#7a6a2a'][i % 4]}" opacity=".9"/>`; }
      g += `<ellipse cx="${w * .3}" cy="${h - 24}" rx="40" ry="6" fill="#2a170c"/><ellipse cx="${w * .78}" cy="${h - 20}" rx="46" ry="7" fill="#2a170c"/>`;
      break;
    }
    case 'docks': case 'beach': {
      g += `<rect y="${h * .55}" width="${w}" height="${h * .45}" fill="url(#${id}sea)"/>`;
      if (scene === 'docks') { g += roofs(h * .56, dark ? '#0e151b' : '#3b4a52', true); g += boat(w * .2, h * .62, .9) + boat(w * .55, h * .66, 1.1) + boat(w * .82, h * .6, .7, '#2a2a2a'); }
      else g += `<path d="M0 ${h * .62} Q${w * .3} ${h * .5} ${w * .6} ${h * .58} T${w} ${h * .52} V${h} H0Z" fill="#c9b27e" opacity=".9"/><path d="M${w * .7} ${h * .7} q20 -25 45 -10 q15 10 0 16 z" fill="#3b3b38"/>`;
      g += wv(h * .74, 3, '#4f8796', .45) + wv(h * .82, 4, '#2b5a69', .7, 'wave-anim2');
      if (scene === 'docks') { g += `<rect x="0" y="${h - 30}" width="${w}" height="10" fill="#4a3220"/>`; for (let x = 10; x < w; x += 46) g += `<rect x="${x}" y="${h - 30}" width="7" height="30" fill="#3a2414"/>`; }
      break;
    }
    case 'sea': case 'ship': {
      g += `<rect y="${h * .5}" width="${w}" height="${h * .5}" fill="url(#${id}sea)"/>`;
      g += boat(w * .28, h * .52, .55, dark ? '#0a0e12' : '#2a3036');
      g += wv(h * .58, 3, '#3d7584', .5) + wv(h * .68, 5, '#2a5867', .7, 'wave-anim2') + wv(h * .8, 6, '#1c4250', .85);
      if (scene === 'ship') { g += `<path d="M-10 ${h} L0 ${h - 34} H${w} L${w + 10} ${h} Z" fill="#4a3220"/><rect x="0" y="${h - 40}" width="${w}" height="8" fill="#5f4128"/>`; for (let x = 8; x < w; x += 30) g += `<rect x="${x}" y="${h - 58}" width="5" height="20" fill="#3a2414"/>`; g += `<rect x="0" y="${h - 60}" width="${w}" height="5" fill="#3a2414"/><rect x="${w * .85}" y="0" width="9" height="${h}" fill="#3a2414"/><path d="M${w * .85} 10 L${w * .5} 20 L${w * .55} 90 L${w * .85} 100 Z" fill="#e8dcc0" opacity=".85"/>`; }
      break;
    }
    case 'house': case 'manor': {
      const eerie = scene === 'house';
      g += `<rect y="${h * .65}" width="${w}" height="${h * .35}" fill="url(#${id}sea)"/>` + wv(h * .78, 3, '#2b5a69', .7);
      g += `<path d="M${w * .35} ${h} L${w * .45} ${h * .55} Q${w * .6} ${h * .45} ${w * .75} ${h * .5} L${w} ${h * .48} V${h} Z" fill="${dark ? '#151a1c' : '#4a4f48'}"/>`;
      const hx = w * .55, hy = h * .5;
      g += `<path d="M${hx} ${hy} v-40 l30 -22 l30 22 v40 z" fill="${dark ? '#0f1214' : '#2f3330'}"/><path d="M${hx + 60} ${hy} v-30 h40 v30z" fill="${dark ? '#0f1214' : '#2f3330'}"/><path d="M${hx + 56} ${hy - 30} l24 -16 l24 16z" fill="${dark ? '#0f1214' : '#2f3330'}"/><rect x="${hx + 46}" y="${hy - 72}" width="7" height="18" fill="${dark ? '#0f1214' : '#2f3330'}"/>`;
      const wc = eerie ? '#8dff9a' : '#ffc861';
      for (const [x, y] of [[hx + 12, hy - 30], [hx + 40, hy - 30], [hx + 26, hy - 50], [hx + 72, hy - 22]]) g += `<rect class="${anim ? 'flicker' : ''}" x="${x}" y="${y}" width="7" height="9" fill="${dark || eerie ? wc : '#1a1a1a'}" opacity="${eerie && !dark ? .55 : .95}"/>`;
      if (eerie) g += `<circle cx="${hx + 30}" cy="${hy - 30}" r="38" fill="${wc}" opacity=".07"/>`;
      break;
    }
    case 'cave': case 'dungeon': {
      g = `<rect width="${w}" height="${h}" fill="#0b0e10"/>`;
      defs += `<radialGradient id="${id}cv" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="${scene === 'cave' ? '#1d4a52' : '#3a2a1a'}"/><stop offset="1" stop-color="#050607"/></radialGradient>`;
      g += `<rect width="${w}" height="${h}" fill="url(#${id}cv)"/>`;
      if (scene === 'cave') { let d = `M0 0 H${w} V20`; for (let x = w; x > 0; x -= 22) d += ` L${x - 11} ${20 + r() * 34} L${x - 22} 20`; g += `<path d="${d} H0Z" fill="#050607"/>`; g += `<path d="M0 ${h * .78} Q${w / 2} ${h * .7} ${w} ${h * .78} V${h} H0Z" fill="#12333a"/>` + wv(h * .82, 2, '#2f8a83', .35); }
      else { for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -14 : 0; x < w; x += 28) g += `<rect x="${x + 1}" y="${y + 1}" width="26" height="14" fill="#2a2620" opacity="${.5 + r() * .4}"/>`; for (const x of [w * .2, w * .8]) g += `<circle cx="${x}" cy="56" r="34" fill="url(#${id}glow)" class="${anim ? 'flicker' : ''}"/><rect x="${x - 3}" y="56" width="6" height="18" fill="#3a2414"/><path d="M${x} 42 q-6 8 0 14 q6 -6 0 -14" fill="#ffb84a"/>`; g += `<rect x="0" y="${h - 22}" width="${w}" height="22" fill="#1a1612"/>`; }
      break;
    }
    case 'marsh': {
      g += `<rect y="${h * .6}" width="${w}" height="${h * .4}" fill="${night ? '#0d1a14' : '#3d5547'}"/>`;
      g += `<path d="M0 ${h * .62} Q${w * .4} ${h * .56} ${w} ${h * .63} V${h * .7} H0Z" fill="${night ? '#0a120e' : '#2b3b30'}"/>`;
      for (const tx of [w * .15, w * .72]) g += `<path d="M${tx} ${h * .62} q-3 -30 4 -48 M${tx + 2} ${h * .3} q-14 -6 -22 -2 M${tx + 3} ${h * .25} q12 -10 20 -6 M${tx + 2} ${h * .4} q10 -2 16 4" stroke="${night ? '#05090a' : '#1e2a22'}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      for (let i = 0; i < 40; i++) { const x = r() * w, y = h * .62 + r() * h * .38; g += `<path d="M${x} ${y} q${r() * 4 - 2} -14 ${r() * 6 - 3} -${18 + r() * 14}" stroke="${night ? '#16251c' : '#5d7a4f'}" stroke-width="1.6" fill="none"/>`; }
      g += fogLayer(h * .62, .35) + fogLayer(h * .8, .25);
      break;
    }
    case 'forest': case 'road': {
      g += `<path d="M0 ${h * .7} Q${w * .3} ${h * .55} ${w * .6} ${h * .65} T${w} ${h * .6} V${h} H0Z" fill="${night ? '#0b1410' : '#4b5e3c'}"/>`;
      const n = scene === 'forest' ? 26 : 8;
      for (let i = 0; i < n; i++) { const x = r() * w, y = h * .55 + r() * h * .4, s = 14 + r() * 22; g += `<path d="M${x} ${y - s * 2} L${x + s * .6} ${y} H${x - s * .6} Z" fill="${night ? '#060b08' : ['#23382a', '#2c4532', '#1b2e22'][i % 3]}"/>`; }
      if (scene === 'road') g += `<path d="M${w * .45} ${h} Q${w * .5} ${h * .8} ${w * .55} ${h * .68}" stroke="#a68a5a" stroke-width="14" fill="none" opacity=".8"/>`;
      break;
    }
    case 'underwater': {
      g = `<rect width="${w}" height="${h}" fill="url(#${id}uw)"/>`;
      defs += `<linearGradient id="${id}uw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c8a9a"/><stop offset=".5" stop-color="#145466"/><stop offset="1" stop-color="#06202b"/></linearGradient>`;
      for (let i = 0; i < 5; i++) g += `<path d="M${40 + i * 80} 0 L${10 + i * 80} ${h} H${50 + i * 80} Z" fill="#cff7ff" opacity=".07"/>`;
      for (let i = 0; i < 9; i++) { const x = r() * w; g += `<path class="${anim ? 'wave-anim' : ''}" d="M${x} ${h} q-8 -20 0 -40 q8 -20 0 -44" stroke="#2f7a52" stroke-width="5" fill="none" stroke-linecap="round"/>`; }
      for (let i = 0; i < 10; i++) g += `<circle class="${anim ? 'bubble-anim' : ''}" style="animation-delay:${(r() * 6).toFixed(1)}s" cx="${r() * w}" cy="${h - 10}" r="${1 + r() * 2.5}" fill="none" stroke="#dff" opacity=".6"/>`;
      g += `<path d="M0 ${h - 12} Q${w / 2} ${h - 24} ${w} ${h - 10} V${h} H0Z" fill="#0b1a1c"/>`;
      g += `<path d="M${w * .6} 60 q14 -8 26 0 q-12 8 -26 0 l-8 -5 v10z" fill="#0b2f3a" opacity=".8"/>`;
      break;
    }
    case 'temple': {
      g = `<rect width="${w}" height="${h}" fill="#1a1612"/>`;
      for (let i = 0; i < 5; i++) { const x = 30 + i * 85; g += `<rect x="${x}" y="20" width="22" height="${h - 40}" fill="#4a4338"/><rect x="${x - 4}" y="16" width="30" height="8" fill="#5a5244"/>`; }
      g += `<rect x="${w / 2 - 40}" y="${h - 50}" width="80" height="30" fill="#3a332a"/><circle cx="${w / 2}" cy="${h - 60}" r="40" fill="url(#${id}glow)" class="${anim ? 'flicker' : ''}"/><rect x="${w / 2 - 2}" y="${h - 70}" width="4" height="18" fill="#efe2c0"/>`;
      g += `<rect x="0" y="${h - 20}" width="${w}" height="20" fill="#26211b"/>`;
      break;
    }
    default: { // town
      g += `<rect y="${h * .7}" width="${w}" height="${h * .3}" fill="url(#${id}sea)"/>` + wv(h * .8, 3, '#2b5a69', .6);
      g += roofs(h * .74, dark ? '#0e151b' : '#40505a', true);
      g += `<path d="M${w * .5} ${h * .74} V${h * .3} L${w * .5 + 8} ${h * .18} L${w * .5 + 16} ${h * .3} V${h * .74}Z" fill="${dark ? '#0b1116' : '#36444c'}"/>`;
      g += roofs(h, dark ? '#070b0e' : '#26323a', true);
    }
  }
  const wx = String(weather || '').toLowerCase();
  if (/fog|mist|haze/.test(wx) && outdoors) g += fogLayer(h * .5, .35) + fogLayer(h * .72, .3);
  if (/rain|storm|squall|drizzle/.test(wx) && outdoors) { g += `<g class="${anim ? 'rain' : ''}" stroke="#cfe3ea" stroke-width="1" opacity=".45">`; for (let i = 0; i < 50; i++) { const x = r() * w, y = r() * h; g += `<line x1="${x}" y1="${y}" x2="${x - 4}" y2="${y + 10}" style="animation-delay:${(r() * .6).toFixed(2)}s"/>`; } g += '</g>'; if (/storm/.test(wx)) g += `<rect width="${w}" height="${h}" fill="#000" opacity=".25"/>`; }
  if (night && !['underwater'].includes(scene)) g += `<rect width="${w}" height="${h}" fill="#000818" opacity=".25"/>`;
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${g}</svg>`;
}

// ---------------------------------------------------------------- Crest icons
export const CREST_ICONS = {
  sword: '<path d="M32 8l5 5-3 26h-4l-3-26z" fill="currentColor"/><rect x="22" y="38" width="20" height="4" rx="2" fill="currentColor"/><rect x="30" y="42" width="4" height="10" fill="currentColor"/><circle cx="32" cy="54" r="3" fill="currentColor"/>',
  axe: '<rect x="30" y="10" width="4" height="44" rx="2" fill="currentColor"/><path d="M34 14c12 0 16 8 16 14s-4 14-16 14z" fill="currentColor"/>',
  bow: '<path d="M20 10c16 8 16 36 0 44" stroke="currentColor" stroke-width="4" fill="none"/><path d="M20 10v44M14 32h34l-6-4m6 4l-6 4" stroke="currentColor" stroke-width="2.5" fill="none"/>',
  staff: '<rect x="30" y="18" width="4" height="38" rx="2" fill="currentColor"/><circle cx="32" cy="14" r="7" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="32" cy="14" r="3" fill="currentColor"/>',
  book: '<path d="M14 16c6-2 12-2 18 2v32c-6-4-12-4-18-2zM50 16c-6-2-12-2-18 2v32c6-4 12-4 18-2z" fill="currentColor"/>',
  sun: '<circle cx="32" cy="32" r="9" fill="currentColor"/><g stroke="currentColor" stroke-width="3">' + Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<line x1="${32 + Math.cos(a) * 14}" y1="${32 + Math.sin(a) * 14}" x2="${32 + Math.cos(a) * 21}" y2="${32 + Math.sin(a) * 21}"/>`; }).join('') + '</g>',
  leaf: '<path d="M14 50C14 26 30 14 52 12c-2 22-14 38-38 38z" fill="currentColor"/><path d="M14 50L40 24" stroke="#0006" stroke-width="2"/>',
  fist: '<rect x="18" y="22" width="28" height="22" rx="6" fill="currentColor"/><path d="M24 22v-6M30 22v-8M36 22v-8M42 22v-6" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><rect x="22" y="44" width="20" height="10" fill="currentColor"/>',
  lute: '<ellipse cx="28" cy="40" rx="12" ry="14" fill="currentColor"/><rect x="34" y="10" width="5" height="26" transform="rotate(20 36 22)" fill="currentColor"/><circle cx="28" cy="40" r="4" fill="#0006"/>',
  dagger: '<path d="M32 8l4 6-2 22h-4l-2-22z" fill="currentColor"/><rect x="24" y="36" width="16" height="3" fill="currentColor"/><rect x="30" y="39" width="4" height="12" fill="currentColor"/>',
  flame: '<path d="M32 8c4 10 14 14 14 28a14 14 0 01-28 0c0-8 4-12 6-16 0 6 4 8 6 8 0-8-2-14 2-20z" fill="currentColor"/>',
  eye: '<path d="M8 32c8-12 40-12 48 0-8 12-40 12-48 0z" fill="currentColor"/><circle cx="32" cy="32" r="7" fill="#0008"/><circle cx="32" cy="32" r="3" fill="currentColor"/>',
  anchor: '<circle cx="32" cy="14" r="5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M32 19v34M22 26h20M14 40c2 10 10 14 18 14s16-4 18-14" stroke="currentColor" stroke-width="4" fill="none"/>',
  skull: '<path d="M18 30a14 14 0 0128 0v8l-4 4v6H22v-6l-4-4z" fill="currentColor"/><circle cx="26" cy="32" r="4" fill="#0008"/><circle cx="38" cy="32" r="4" fill="#0008"/>',
  moon: '<path d="M40 10a22 22 0 100 44 18 18 0 010-44z" fill="currentColor"/>',
  wave: '<path d="M8 38c8-10 16-10 24 0s16 10 24 0M8 28c8-10 16-10 24 0s16 10 24 0" stroke="currentColor" stroke-width="4" fill="none"/>',
  shield: '<path d="M32 8l20 7v14c0 14-9 22-20 27C21 51 12 43 12 29V15z" fill="currentColor"/>',
  star: '<path d="M32 8l6 16 17 1-13 11 4 17-14-9-14 9 4-17L9 25l17-1z" fill="currentColor"/>',
};
export function crestSVG(color = '#2a6f6f', icon = 'sword') {
  const id = uidg('c');
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="${id}" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="${esc(color)}"/><stop offset="1" stop-color="#05090b"/></radialGradient></defs><rect width="64" height="64" fill="url(#${id})"/><circle cx="32" cy="32" r="27" fill="none" stroke="#f3cd74" stroke-width="1.5" opacity=".7"/><g color="#f3dca0" opacity=".95">${CREST_ICONS[icon] || CREST_ICONS.sword}</g></svg>`;
}
export function portraitHTML(p, name = '') {
  if (p?.type === 'image' && p.data) return `<img src="${esc(p.data)}" alt="${esc(name)}">`;
  return crestSVG(p?.color, p?.icon);
}
const CLASS_ICON = { barbarian: 'axe', bard: 'lute', cleric: 'sun', druid: 'leaf', fighter: 'sword', monk: 'fist', paladin: 'shield', ranger: 'bow', rogue: 'dagger', sorcerer: 'flame', warlock: 'eye', wizard: 'book' };
export const classIcon = cls => CLASS_ICON[cls] || 'sword';

export function npcSVG(name = '?') {
  const h = hash(name); const r = prng(h); const hues = [20, 35, 200, 160, 280, 0, 45];
  const hue = hues[h % hues.length]; const skin = ['#e8c4a0', '#c99a72', '#8d5a3b', '#f1d3b5', '#6b4630', '#b9d1a0'][h % 6];
  const hat = h % 4; const id = uidg('n');
  const hatSvg = hat === 0 ? `<path d="M14 24c4-8 32-8 36 0l6 2c-8 4-40 4-48 0z" fill="#1b1410"/>` : hat === 1 ? `<path d="M18 30c0-14 28-14 28 0v4H18z" fill="hsl(${hue},30%,25%)"/><path d="M12 36c6-10 34-10 40 0" stroke="hsl(${hue},30%,20%)" stroke-width="6" fill="none"/>` : hat === 2 ? `<path d="M20 24c2-8 22-8 24 0" stroke="#d9d0bd" stroke-width="5" fill="none"/>` : '';
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="${id}" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="hsl(${hue},35%,38%)"/><stop offset="1" stop-color="hsl(${hue},40%,10%)"/></radialGradient></defs><rect width="64" height="64" fill="url(#${id})"/><path d="M10 64c2-14 10-20 22-20s20 6 22 20z" fill="hsl(${(hue + 180) % 360},25%,${20 + r() * 15}%)"/><circle cx="32" cy="30" r="12" fill="${skin}"/><circle cx="27.5" cy="29" r="1.4" fill="#1a1410"/><circle cx="36.5" cy="29" r="1.4" fill="#1a1410"/>${r() > .5 ? `<path d="M24 36c4 6 12 6 16 0" fill="#3a2a1a" opacity=".85"/>` : `<path d="M28 36q4 2 8 0" stroke="#5a3a2a" stroke-width="1.4" fill="none"/>`}${hatSvg}</svg>`;
}
const ENEMY_GLYPH = { humanoid: 'skull', undead: 'skull', beast: 'fang', monstrosity: 'eye', fey: 'moon', elemental: 'wave', giant: 'fist', fiend: 'flame', aberration: 'eye', construct: 'shield', dragon: 'flame', ooze: 'wave', plant: 'leaf' };
export function enemySVG(type = 'humanoid', name = '') {
  const g = ENEMY_GLYPH[type] || 'skull'; const id = uidg('e'); const hue = type === 'undead' ? 140 : type === 'beast' ? 25 : type === 'fey' ? 280 : type === 'elemental' ? 195 : 0;
  const icon = g === 'fang' ? '<path d="M14 18h36l-6 14-4-8-4 22-4-22-4 8-4-8-4 22-4-22z" fill="currentColor"/>' : (CREST_ICONS[g] || CREST_ICONS.skull);
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="${id}" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="hsl(${hue},45%,30%)"/><stop offset="1" stop-color="#0a0606"/></radialGradient></defs><rect width="64" height="64" fill="url(#${id})"/><g color="#ffd0c8" opacity=".9">${icon}</g><text x="32" y="60" text-anchor="middle" font-size="9" font-family="Georgia" fill="#fff" opacity=".8">${esc(String(name).slice(-1).match(/[A-Z]/) ? name.slice(-1) : '')}</text></svg>`;
}

// ---------------------------------------------------------------- Item icons
const ITEM_PATHS = {
  sword: '<path d="M44 6l6 6-24 24-6-6z" fill="#cfd8dc"/><path d="M18 34l12 12-4 4-12-12z" fill="#8d6e63"/><path d="M10 46l8 8-4 4-8-8z" fill="#d4a64a"/>',
  axe: '<rect x="28" y="8" width="5" height="46" rx="2" fill="#8d6e63"/><path d="M33 10c14 2 18 10 18 16s-4 14-18 16z" fill="#cfd8dc"/>',
  bow: '<path d="M18 8c20 10 20 38 0 48" stroke="#8d6e63" stroke-width="5" fill="none"/><path d="M18 8v48" stroke="#eee" stroke-width="1.5"/>',
  crossbow: '<rect x="8" y="28" width="46" height="6" rx="2" fill="#8d6e63"/><path d="M40 12c-6 8-6 30 0 38" stroke="#cfd8dc" stroke-width="4" fill="none"/><path d="M40 12L22 31l18 19" stroke="#eee" stroke-width="1.2" fill="none"/>',
  dagger: '<path d="M40 8l6 6-18 18-6-6z" fill="#cfd8dc"/><path d="M20 30l14 14-3 3-14-14z" fill="#d4a64a"/><rect x="12" y="38" width="6" height="14" transform="rotate(-45 15 45)" fill="#6d4c41"/>',
  mace: '<rect x="29" y="22" width="5" height="34" fill="#8d6e63"/><circle cx="31.5" cy="18" r="11" fill="#90a4ae"/><path d="M31.5 4v6M20 18h-5M43 18h5M23 9l4 4M40 9l-4 4" stroke="#90a4ae" stroke-width="3"/>',
  staff: '<rect x="29" y="14" width="5" height="44" rx="2" fill="#8d6e63"/><circle cx="31.5" cy="11" r="7" fill="#7fd1ff" opacity=".85"/>',
  spear: '<rect x="29" y="16" width="4" height="42" fill="#8d6e63"/><path d="M31 2l7 16H24z" fill="#cfd8dc"/>',
  armor: '<path d="M18 10l8 4h12l8-4 8 10-6 6v26H16V26l-6-6z" fill="#90a4ae"/><path d="M26 14v38M38 14v38" stroke="#607d8b" stroke-width="2"/>',
  shield: '<path d="M32 6l20 8v16c0 14-9 22-20 28C21 52 12 44 12 30V14z" fill="#8d6e63" stroke="#d4a64a" stroke-width="3"/><path d="M32 14v36" stroke="#d4a64a" stroke-width="3"/>',
  potion: '<path d="M26 6h12v12l10 14a14 14 0 01-11 22H27A14 14 0 0116 32l10-14z" fill="#ef5350" opacity=".9"/><rect x="25" y="4" width="14" height="6" rx="2" fill="#8d6e63"/><ellipse cx="26" cy="34" rx="3" ry="6" fill="#fff" opacity=".4"/>',
  scroll: '<rect x="14" y="12" width="36" height="40" rx="4" fill="#efe0b8"/><rect x="10" y="8" width="44" height="8" rx="4" fill="#d4c08f"/><rect x="10" y="48" width="44" height="8" rx="4" fill="#d4c08f"/><path d="M20 24h24M20 30h24M20 36h16" stroke="#8d6e63" stroke-width="2"/>',
  book: '<path d="M12 10h30a6 6 0 016 6v38H18a6 6 0 01-6-6z" fill="#6d3a2a"/><path d="M18 48h30v6H18z" fill="#efe0b8"/><path d="M22 18h18" stroke="#d4a64a" stroke-width="3"/>',
  ring: '<circle cx="32" cy="36" r="14" fill="none" stroke="#d4a64a" stroke-width="5"/><path d="M26 18l6-10 6 10-6 6z" fill="#64b5f6"/>',
  coin: '<circle cx="32" cy="32" r="18" fill="#d4a64a" stroke="#a87c2a" stroke-width="3"/><text x="32" y="38" text-anchor="middle" font-size="16" font-family="Georgia" fill="#6d4c1a">G</text>',
  pack: '<path d="M18 20h28v34H18z" fill="#8d6e63"/><path d="M22 20c0-10 20-10 20 0" stroke="#5d4037" stroke-width="4" fill="none"/><rect x="24" y="30" width="16" height="10" rx="2" fill="#6d4c41"/>',
  rope: '<circle cx="32" cy="32" r="16" fill="none" stroke="#c8a96a" stroke-width="6"/><circle cx="32" cy="32" r="7" fill="none" stroke="#a68a4a" stroke-width="4"/>',
  torch: '<rect x="29" y="26" width="6" height="30" fill="#8d6e63"/><path d="M32 6c4 8 10 10 8 18a8 8 0 01-16 0c0-6 6-8 8-18z" fill="#ffb74d"/>',
  tool: '<path d="M14 50l22-22 6 6-22 22z" fill="#90a4ae"/><circle cx="44" cy="20" r="10" fill="none" stroke="#90a4ae" stroke-width="5"/>',
  food: '<ellipse cx="32" cy="38" rx="20" ry="12" fill="#c8a96a"/><path d="M18 34c4-8 24-8 28 0" stroke="#8d6e63" stroke-width="3" fill="none"/>',
  gem: '<path d="M20 16h24l10 12-22 26L10 28z" fill="#ab47bc"/><path d="M20 16l12 38 12-38M10 28h44" stroke="#e1bee7" stroke-width="1.5" fill="none"/>',
  bag: '<path d="M20 22h24l6 32H14z" fill="#a1887f"/><path d="M24 22c0-8 16-8 16 0" stroke="#6d4c41" stroke-width="3" fill="none"/>',
  instrument: '<ellipse cx="26" cy="40" rx="12" ry="14" fill="#a1887f"/><rect x="32" y="8" width="5" height="28" transform="rotate(25 34 22)" fill="#6d4c41"/>',
};
export function itemIcon(info = {}, key = '') {
  let k = 'bag'; const n = (info.name || key || '').toLowerCase();
  if (info.kind === 'weapon') k = /axe/.test(n) ? 'axe' : /crossbow/.test(n) ? 'crossbow' : /bow/.test(n) ? 'bow' : /dagger|dart/.test(n) ? 'dagger' : /mace|club|hammer|flail|morningstar|pin|maul/.test(n) ? 'mace' : /staff/.test(n) ? 'staff' : /spear|trident|pike|javelin|glaive|halberd|lance/.test(n) ? 'spear' : 'sword';
  else if (info.kind === 'armor') k = info.type === 'shield' ? 'shield' : 'armor';
  else if (/potion|antitoxin|vial|flask|holy water|fire/.test(n)) k = 'potion';
  else if (/scroll|map|letter|note/.test(n)) k = 'scroll'; else if (/book|spellbook|prayer/.test(n)) k = 'book';
  else if (/ring|amulet|pendant|charm|necklace|signet/.test(n)) k = 'ring'; else if (/gem|pearl|crystal|focus/.test(n)) k = 'gem';
  else if (/coin|gold/.test(n)) k = 'coin'; else if (/pack|backpack/.test(n)) k = 'pack'; else if (/rope|string/.test(n)) k = 'rope';
  else if (/torch|candle|lantern/.test(n)) k = 'torch'; else if (/tools|kit|crowbar|hammer|piton|hook/.test(n)) k = 'tool';
  else if (/ration|food|berr/.test(n)) k = 'food'; else if (/lute|flute|drum/.test(n)) k = 'instrument';
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${ITEM_PATHS[k]}</svg>`;
}

// ---------------------------------------------------------------- Dice faces
export function dieSVG(sides = 20, value = '', { color = '#f1cb72', ink = '#3a2410', size = 86 } = {}) {
  const id = uidg('d'); const c = 50;
  const poly = (n, r, rot = -90) => Array.from({ length: n }, (_, i) => { const a = (rot + i * 360 / n) * Math.PI / 180; return `${(c + Math.cos(a) * r).toFixed(1)},${(c + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
  let shape;
  switch (+sides) {
    case 4: shape = `<polygon points="${poly(3, 46)}"/>`; break;
    case 6: shape = `<rect x="10" y="10" width="80" height="80" rx="12"/>`; break;
    case 8: shape = `<polygon points="${poly(4, 46)}"/><path d="M4 50H96" stroke="${ink}" stroke-opacity=".25" fill="none"/>`; break;
    case 10: case 100: shape = `<polygon points="50,4 94,40 50,96 6,40"/><path d="M6 40L50 58 94 40M50 58V96" stroke="${ink}" stroke-opacity=".25" fill="none"/>`; break;
    case 12: shape = `<polygon points="${poly(5, 46)}"/><polygon points="${poly(5, 26, 90)}" fill="none" stroke="${ink}" stroke-opacity=".25"/>`; break;
    default: shape = `<polygon points="${poly(6, 46, -90)}"/><polygon points="50,14 82,68 18,68" fill="none" stroke="${ink}" stroke-opacity=".3"/><path d="M50 4V14M90 27L82 68M10 27L18 68M50 96L82 68M50 96L18 68" stroke="${ink}" stroke-opacity=".25"/>`;
  }
  const fs = String(value).length > 2 ? 26 : 34;
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d8"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="#8a5a1c"/></linearGradient></defs><g fill="url(#${id})" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round">${shape}</g><text x="50" y="${sides == 4 ? 66 : 58}" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="700" font-size="${fs}" fill="${ink}">${esc(value)}</text></svg>`;
}
