// Tiny DOM helpers: escaping, toasts, bottom-sheet modals, markdown-lite.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function md(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>').replace(/_(.+?)_/g, '<i>$1</i>')
    .split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
}
export function toast(msg, kind = '', ms = 3200) {
  const box = document.getElementById('toasts'); const el = document.createElement('div');
  el.className = 'toast ' + kind; el.textContent = msg; box.appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, ms);
}
let modalStack = [];
export function modal(html, { parch = false, onClose, onMount } = {}) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet ${parch ? 'parchsheet' : ''}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const close = () => { ov.remove(); modalStack = modalStack.filter(m => m !== api); onClose?.(); };
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(ov);
  const api = { el: ov.querySelector('.sheet'), close, set(h) { api.el.innerHTML = `<div class="grab"></div>${h}`; onMount?.(api); } };
  modalStack.push(api); onMount?.(api); return api;
}
export function closeAllModals() { [...modalStack].forEach(m => m.close()); }
export function confirmBox(text, okLabel = 'Confirm', danger = false) {
  return new Promise(res => {
    const m = modal(`<h2>${esc(text)}</h2><div class="row" style="margin-top:14px"><button class="btn ghost grow" data-close>Cancel</button><button class="btn ${danger ? 'red' : 'gold'} grow" id="cfm-ok">${esc(okLabel)}</button></div>`, { onClose: () => res(false) });
    m.el.querySelector('#cfm-ok').onclick = () => { res(true); m.close(); };
  });
}
export function promptBox(title, { value = '', placeholder = '', type = 'text', okLabel = 'OK', multiline = false } = {}) {
  return new Promise(res => {
    const input = multiline ? `<textarea id="pb-in" rows="5" placeholder="${esc(placeholder)}">${esc(value)}</textarea>` : `<input id="pb-in" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
    let done = false;
    const m = modal(`<h2>${esc(title)}</h2>${input}<div class="row" style="margin-top:12px"><button class="btn ghost grow" data-close>Cancel</button><button class="btn gold grow" id="pb-ok">${esc(okLabel)}</button></div>`, { onClose: () => { if (!done) res(null); } });
    const el = m.el.querySelector('#pb-in'); setTimeout(() => el.focus(), 50);
    m.el.querySelector('#pb-ok').onclick = () => { done = true; res(el.value); m.close(); };
  });
}
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function fmtMod(n) { return (n >= 0 ? '+' : '') + n; }
export function hpClass(cur, max) { const p = cur / Math.max(1, max); return p > 0.6 ? '' : p > 0.3 ? 'mid' : 'low'; }
export function timeAgo(ts) { const s = (Date.now() - ts) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; }
export const titleCase = s => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
export const ICONS = {
  adventure: '<svg viewBox="0 0 24 24"><path d="M3 20l5-14 4 8 3-5 6 11z"/><circle cx="17" cy="5" r="2"/></svg>',
  hero: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/></svg>',
  pack: '<svg viewBox="0 0 24 24"><path d="M7 8V6a5 5 0 0110 0v2"/><rect x="4" y="8" width="16" height="13" rx="3"/><path d="M9 13h6"/></svg>',
  magic: '<svg viewBox="0 0 24 24"><path d="M12 2l2.5 6.5L21 9l-5 4.5L17.5 21 12 17l-5.5 4L8 13.5 3 9l6.5-.5z"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>',
  journal: '<svg viewBox="0 0 24 24"><path d="M5 3h12a2 2 0 012 2v16H7a2 2 0 01-2-2z"/><path d="M5 19a2 2 0 012-2h12M9 7h6M9 11h6"/></svg>',
  party: '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c.5-4 3-6 6-6s5.5 2 6 6M14 15c3 0 6 1.5 7 5"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M3 20l18-8L3 4l2 8zm2-8h8"/></svg>',
  quill: '<svg class="quill" viewBox="0 0 24 24" fill="none" stroke="#d2a24c" stroke-width="1.6"><path d="M20 3C12 4 7 10 5 19l2-1c1-3 3-5 5-6-2 0-3 0-4 1 2-4 6-8 12-10z"/><path d="M4 21l3-3"/></svg>',
};
