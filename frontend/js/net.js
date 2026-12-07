// WebSocket connection with automatic reconnection, heartbeats, and a resend queue (server de-duplicates by cid).
export class Connection {
  constructor({ baseUrl, session, onMessage, onStatus }) {
    this.base = baseUrl.replace(/\/$/, ''); this.session = session; this.onMessage = onMessage; this.onStatus = onStatus;
    this.outbox = []; this.retry = 0; this.closedByUser = false; this.status = 'connecting'; this.seq = 0;
    this.connect();
    this.vis = () => { if (document.visibilityState === 'visible' && (!this.ws || this.ws.readyState > 1)) { this.retry = 0; this.connect(); } };
    document.addEventListener('visibilitychange', this.vis); window.addEventListener('online', this.vis);
  }
  url() { return `${this.base.replace(/^http/, 'ws')}/api/campaign/${this.session.campaignId}/ws?token=${encodeURIComponent(this.session.token)}`; }
  setStatus(s) { this.status = s; this.onStatus?.(s); }
  connect() {
    if (this.closedByUser) return; clearTimeout(this.timer);
    try { this.ws?.close(); } catch {}
    this.setStatus(this.retry ? 'reconnecting' : 'connecting');
    const ws = new WebSocket(this.url()); this.ws = ws;
    ws.onopen = () => { this.retry = 0; this.setStatus('online'); for (const m of this.outbox) ws.send(JSON.stringify(m)); this.hb = setInterval(() => { if (ws.readyState === 1) ws.send('{"t":"ping"}'); }, 25000); };
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.t === 'ack') this.outbox = this.outbox.filter(x => x.cid !== m.cid); this.onMessage?.(m); };
    ws.onclose = ev => {
      clearInterval(this.hb); if (this.ws !== ws) return;
      if (this.closedByUser) return;
      if ([4000, 4001].includes(ev.code)) { this.setStatus(ev.code === 4000 ? 'deleted' : 'kicked'); return; }
      this.retry++; const delay = Math.min(10000, 400 * 2 ** Math.min(this.retry, 5)) + Math.random() * 300;
      this.setStatus(this.retry > 3 ? 'offline' : 'reconnecting'); this.timer = setTimeout(() => this.connect(), delay);
    };
    ws.onerror = () => {};
  }
  send(msg) {
    msg.cid = msg.cid || `${this.session.playerId}-${Date.now().toString(36)}-${(++this.seq).toString(36)}`;
    if (!['ping', 'draft', 'history', 'ref_list'].includes(msg.t)) this.outbox.push(msg);
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
    return msg.cid;
  }
  close() { this.closedByUser = true; clearTimeout(this.timer); clearInterval(this.hb); document.removeEventListener('visibilitychange', this.vis); window.removeEventListener('online', this.vis); try { this.ws?.close(); } catch {} }
}

export async function api(base, path, body) {
  const r = await fetch(base.replace(/\/$/, '') + path, { method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  let data = {}; try { data = await r.json(); } catch {}
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}
