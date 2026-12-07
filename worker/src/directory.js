// Global directory: maps 4-letter room codes to campaign ids and tracks global daily usage caps.
import { DurableObject } from 'cloudflare:workers';
import { roomCode, json, today } from './util.js';

export class Directory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT 0);`);
  }
  usageToday() { return this.sql.exec('SELECT calls, cost, created FROM usage WHERE day = ?', today()).toArray()[0] || { calls: 0, cost: 0, created: 0 }; }
  async fetch(req) {
    const url = new URL(req.url); const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    switch (url.pathname) {
      case '/allocate': {
        const u = this.usageToday(); const max = +(this.env.MAX_CAMPAIGNS_PER_DAY || 5);
        if (u.created >= max) return json({ error: `Daily campaign creation limit (${max}) reached. Try again tomorrow or raise MAX_CAMPAIGNS_PER_DAY.` }, 429);
        for (let i = 0; i < 50; i++) {
          const code = roomCode();
          if (!this.sql.exec('SELECT 1 FROM rooms WHERE code = ?', code).toArray().length) {
            this.sql.exec('INSERT INTO rooms (code, campaign_id, created) VALUES (?, ?, ?)', code, body.campaignId, Date.now());
            this.sql.exec('INSERT INTO usage (day, created) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET created = created + 1', today());
            return json({ code });
          }
        }
        return json({ error: 'No free room codes' }, 503);
      }
      case '/lookup': { const code = String(url.searchParams.get('code') || '').toUpperCase(); const r = this.sql.exec('SELECT campaign_id FROM rooms WHERE code = ?', code).toArray()[0]; return r ? json({ campaignId: r.campaign_id }) : json({ error: 'No campaign with that code.' }, 404); }
      case '/free': { this.sql.exec('DELETE FROM rooms WHERE code = ? AND campaign_id = ?', String(body.code || ''), String(body.campaignId || '')); return json({ ok: true }); }
      case '/usage': {
        if (req.method === 'POST') this.sql.exec('INSERT INTO usage (day, calls, cost) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET calls = calls + excluded.calls, cost = cost + excluded.cost', today(), +body.calls || 0, +body.cost || 0);
        const u = this.usageToday();
        return json({ ...u, maxCalls: +(this.env.GLOBAL_MAX_AI_CALLS_PER_DAY || 250), maxCost: +(this.env.GLOBAL_DAILY_BUDGET_USD || 1) });
      }
      default: return json({ error: 'not found' }, 404);
    }
  }
}
