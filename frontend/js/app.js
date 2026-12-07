// Shared client state, sessions and preferences.
import { derive } from './rules/engine.js';

const SKEY = 'saltmarsh.sessions', PKEY = 'saltmarsh.prefs', WKEY = 'saltmarsh.worker';
export const app = {
  session: null, state: null, log: [], conn: null, status: 'idle', tab: 'adventure', screen: 'home', listeners: new Set(),
  get me() { return this.state?.characters?.[this.state?.you] || null; },
  get you() { return this.state?.you; },
  get partnerId() { return this.you === 'p1' ? 'p2' : 'p1'; },
  get partner() { return this.state?.characters?.[this.partnerId] || null; },
  derived: {}, dOf(pid) { const ch = this.state?.characters?.[pid]; if (!ch) return null; const key = pid + ':' + JSON.stringify([ch.level, ch.inventory?.length, ch.inventory?.map(i => [i.id, i.equipped, i.attuned, i.qty]).join(), ch.effects?.map(e => e.key).join(), ch.conditions?.join(), ch.asi?.length, ch.exhaustion, ch.spells?.prepared?.join(), ch.spells?.known?.join(), ch.subclass, ch.fightingStyles?.join(), ch.expertise?.join()]); if (this.derived[pid]?.key !== key) this.derived[pid] = { key, d: derive(ch) }; return this.derived[pid].d; },
  get d() { return this.dOf(this.you); },
  nameOf(pid) { return this.state?.characters?.[pid]?.name || this.state?.players?.[pid]?.name || pid; },
  send(msg) { return this.conn?.send(msg); },
};

export function workerUrl() { return (window.SALTMARSH_CONFIG?.WORKER_URL || localStorage.getItem(WKEY) || '').replace(/\/$/, ''); }
export function setWorkerUrl(u) { localStorage.setItem(WKEY, u.replace(/\/$/, '')); }
export function sessions() { try { return JSON.parse(localStorage.getItem(SKEY) || '[]'); } catch { return []; } }
export function saveSession(s) { const all = sessions().filter(x => x.campaignId !== s.campaignId); all.unshift({ ...s, lastPlayed: Date.now() }); localStorage.setItem(SKEY, JSON.stringify(all.slice(0, 12))); localStorage.setItem('saltmarsh.current', s.campaignId); }
export function removeSession(id) { localStorage.setItem(SKEY, JSON.stringify(sessions().filter(x => x.campaignId !== id))); if (localStorage.getItem('saltmarsh.current') === id) localStorage.removeItem('saltmarsh.current'); }
export function currentSession() { const id = localStorage.getItem('saltmarsh.current'); return sessions().find(s => s.campaignId === id) || null; }
export function prefs() { try { return { textSize: 16, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, music: 30, sfx: 70, tts: false, ttsRate: 1, ...JSON.parse(localStorage.getItem(PKEY) || '{}') }; } catch { return {}; } }
export function setPref(k, v) { const p = prefs(); p[k] = v; localStorage.setItem(PKEY, JSON.stringify(p)); applyPrefs(); }
export function applyPrefs() { const p = prefs(); document.documentElement.style.setProperty('--fs', (p.textSize || 16) + 'px'); document.body.classList.toggle('reduced', !!p.reduced); }
export function transferLink(s) { const data = btoa(unescape(encodeURIComponent(JSON.stringify({ c: s.campaignId, t: s.token, p: s.playerId, k: s.code, w: workerUrl() })))); return location.origin + location.pathname + '#transfer=' + data; }
export function inviteLink(code) { return location.origin + location.pathname + '?join=' + code; }
