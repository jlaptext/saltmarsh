// Crypto helpers: unbiased dice RNG, tokens and hashing.
export function cryptoRng(n) {
  if (!Number.isInteger(n) || n < 1) return 1;
  const limit = Math.floor(0x100000000 / n) * n; const buf = new Uint32Array(1);
  for (;;) { crypto.getRandomValues(buf); if (buf[0] < limit) return 1 + (buf[0] % n); }
}
export function randomToken(bytes = 32) {
  const b = new Uint8Array(bytes); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export function timingSafeEqual(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const BLOCK = new Set(['FUCK', 'SHIT', 'CUNT', 'DAMN', 'PISS', 'DICK', 'COCK', 'SLUT', 'TWAT', 'NAZI', 'RAPE', 'KILL', 'HELL', 'ANAL']);
export function roomCode() { for (;;) { let s = ''; for (let i = 0; i < 4; i++) s += LETTERS[cryptoRng(LETTERS.length) - 1]; if (!BLOCK.has(s)) return s; } }
export function json(data, status = 200, headers = {}) { return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } }); }
export function today() { return new Date().toISOString().slice(0, 10); }
export function clip(s, n) { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
export const sleep = ms => new Promise(r => setTimeout(r, ms));
