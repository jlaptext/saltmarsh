// Cloudflare Worker entry: public HTTP API + WebSocket routing to per-campaign Durable Objects.
import { json, timingSafeEqual, clip } from './util.js';
import { isMock, DEFAULT_MODEL } from './dm.js';
export { CampaignRoom } from './campaign-room.js';
export { Directory } from './directory.js';

const ID_RE = /^[0-9a-f]{64}$/;

function cors(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean);
  const ok = allowed.includes('*') || allowed.includes(origin);
  return { ok, headers: { 'Access-Control-Allow-Origin': ok ? (allowed.includes('*') ? '*' : origin) : 'null', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,x-player-token', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } };
}
const dir = env => env.DIRECTORY.get(env.DIRECTORY.idFromName('global'));
const room = (env, id) => env.CAMPAIGN.get(env.CAMPAIGN.idFromString(id));
const ipHits = new Map();
function ipLimited(req, max = 20) { const ip = req.headers.get('CF-Connecting-IP') || 'local'; const now = Date.now(); const arr = (ipHits.get(ip) || []).filter(t => now - t < 3600e3); if (arr.length >= max) return true; arr.push(now); ipHits.set(ip, arr); return false; }

export default {
  async fetch(req, env) {
    const url = new URL(req.url); const { ok, headers } = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const respond = (data, status = 200) => json(data, status, headers);
    try {
      if (url.pathname === '/' || url.pathname === '/api/health') return respond({ ok: true, service: 'saltmarsh-dm', mockAI: isMock(env), model: env.DM_MODEL || DEFAULT_MODEL, provider: 'cloudflare-workers-ai', aiBound: !!env.AI, accessCodeRequired: !!env.ACCESS_CODE });
      if (!ok) return respond({ error: 'Origin not allowed. Add your GitHub Pages URL to ALLOWED_ORIGINS.' }, 403);

      if (url.pathname === '/api/create' && req.method === 'POST') {
        if (ipLimited(req, 15)) return respond({ error: 'Too many campaigns created from this network. Try later.' }, 429);
        const body = await req.json().catch(() => ({}));
        if (env.ACCESS_CODE && !timingSafeEqual(String(body.accessCode || ''), String(env.ACCESS_CODE))) return respond({ error: 'Wrong access code. Ask the person who deployed this game for it.' }, 403);
        const id = env.CAMPAIGN.newUniqueId(); const campaignId = id.toString();
        const a = await (await dir(env).fetch('https://dir/allocate', { method: 'POST', body: JSON.stringify({ campaignId }) })).json();
        if (a.error) return respond(a, 429);
        const backup = body.backup && body.backup.format === 'saltmarsh-campaign-backup' ? body.backup : null;
        const r = await room(env, campaignId).fetch('https://room/init', { method: 'POST', body: JSON.stringify({ campaignId, code: a.code, hostName: clip(body.playerName || 'Player 1', 24), backup }) });
        return respond(await r.json(), r.status);
      }
      if (url.pathname === '/api/join' && req.method === 'POST') {
        if (ipLimited(req, 60)) return respond({ error: 'Too many attempts. Try later.' }, 429);
        const body = await req.json().catch(() => ({})); const code = String(body.code || '').trim().toUpperCase();
        if (!/^[A-Z]{4}$/.test(code)) return respond({ error: 'Room codes are 4 letters.' }, 400);
        const l = await dir(env).fetch('https://dir/lookup?code=' + code); const lj = await l.json();
        if (!l.ok) return respond(lj, l.status);
        const r = await room(env, lj.campaignId).fetch('https://room/join', { method: 'POST', body: JSON.stringify({ playerName: clip(body.playerName || 'Player 2', 24) }) });
        return respond(await r.json(), r.status);
      }
      const m = url.pathname.match(/^\/api\/campaign\/([0-9a-f]{64})\/(ws|export|delete)$/);
      if (m) {
        const [, id, action] = m; if (!ID_RE.test(id)) return respond({ error: 'bad id' }, 400);
        const inner = new URL('https://room/' + action); inner.search = url.search;
        if (action === 'ws') return room(env, id).fetch(new Request(inner, req));
        const r = await room(env, id).fetch(new Request(inner, { method: req.method, headers: req.headers, body: req.method === 'POST' ? await req.text() : undefined }));
        if (action === 'delete') { const d = await r.json(); if (r.ok) await dir(env).fetch('https://dir/free', { method: 'POST', body: JSON.stringify({ code: d.code, campaignId: d.campaignId }) }); return respond(d, r.status); }
        const out = new Response(r.body, r); for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
        return out;
      }
      return respond({ error: 'Not found' }, 404);
    } catch (e) {
      console.error(e?.stack || e); return respond({ error: 'Server error: ' + clip(e.message, 200) }, 500);
    }
  },
};
