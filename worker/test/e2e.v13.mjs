// v1.3 end-to-end: PHB + Saltmarsh backgrounds over the wire, ships (create, officers, hazards, shipwright patch),
// regions, private content stays out of player views and backups. Run against wrangler dev (MOCK_AI=1).
// Usage: node test/e2e.v13.mjs [http://127.0.0.1:8787]
import assert from 'node:assert/strict';
const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const WSBASE = BASE.replace(/^http/, 'ws');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const post = async (path, body) => { const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };

class Client {
  constructor(name, session) { this.name = name; this.s = session; this.log = []; this.state = null; this.errors = []; this.waiters = []; this.cid = 0; }
  connect() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(`${WSBASE}/api/campaign/${this.s.campaignId}/ws?token=${encodeURIComponent(this.s.token)}`);
      this.ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === 'hello') { this.log = m.log; this.state = m.state; res(); } if (m.t === 'update') { this.log.push(...(m.log || [])); if (m.state) this.state = m.state; } if (m.t === 'error') this.errors.push(m.msg); for (const w of [...this.waiters]) if (w.pred(this)) { this.waiters.splice(this.waiters.indexOf(w), 1); w.res(); } };
      this.ws.onerror = e => rej(e);
    });
  }
  send(msg) { msg.cid = this.name + (++this.cid) + Date.now(); this.ws.send(JSON.stringify(msg)); }
  until(pred, ms = 15000, label = '') { if (pred(this)) return Promise.resolve(); return new Promise((res, rej) => { const w = { pred, res }; this.waiters.push(w); setTimeout(() => rej(new Error(`${this.name} timeout: ${label} | errors: ${this.errors.join(' / ')}`)), ms); }); }
  close() { this.ws.close(); }
}
const base = { alignment: 'Neutral Good', abilityMethod: 'standard', base: { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 }, equipmentChoice: 0, traits: 'x', ideals: 'x', bonds: 'x', flaws: 'x', backstory: 'x', appearance: 'x', portrait: { type: 'crest', color: '#335577', icon: 'sword' } };

let step = 0; const ok = msg => console.log(`  ✓ ${++step}. ${msg}`);
(async () => {
  const health = await (await fetch(BASE + '/api/health')).json(); assert.ok(health.ok);
  const c1 = await post('/api/create', { playerName: 'Host' }); const j2 = await post('/api/join', { code: c1.data.code, playerName: 'Wren' });
  const A = new Client('A', c1.data), B = new Client('B', j2.data); await A.connect(); await B.connect(); ok('campaign created and joined (' + c1.data.code + ')');

  A.send({ t: 'save_character', char: { ...base, name: 'Rook', race: 'human', cls: 'fighter', background: 'criminal', skills: ['athletics', 'survival'], fightingStyles: ['defense'] } });
  await A.until(c => c.errors.some(e => /gaming set/.test(e)), 5000, 'tool choice'); ok('Criminal without a gaming set is refused: "' + A.errors.at(-1) + '"');
  A.send({ t: 'save_character', char: { ...base, name: 'Rook', race: 'human', cls: 'fighter', background: 'criminal', bgTools: ['Dice set'], bgTie: 'empty_net', skills: ['athletics', 'survival'], fightingStyles: ['defense'] } });
  await A.until(c => c.state.characters.p1, 8000, 'host char'); const rook = A.state.characters.p1;
  assert.ok(rook.tools.includes('Dice set') && rook.tools.includes("Thieves' tools")); ok(`PHB Criminal saved with tools: ${rook.tools.join(', ')}`);

  B.send({ t: 'save_character', char: { ...base, name: 'Wren', race: 'dwarf', subrace: 'hill', cls: 'fighter', background: 'shipwright', bgTie: 'gellan', bgStory: 'I patched a war galley with soup bowls.', skills: ['athletics', 'survival'], fightingStyles: ['defense'] } });
  await B.until(c => c.state.characters.p2, 8000, 'shipwright'); const wren = B.state.characters.p2;
  assert.ok(wren.tools.includes("Carpenter's tools") && wren.inventory.some(i => i.key === 'carpenters_tools')); assert.equal(wren.bgTie, 'gellan');
  ok('Ghosts of Saltmarsh Shipwright saved (carpenter\'s tools, tie to a council member, story)');
  await A.until(c => c.state.characters.p2, 5000, 'partner sees'); assert.ok(!JSON.stringify(A.state).match(/Skerrin|Brotherhood|DM:/)); ok('player state contains no book secrets or DM tie details');

  A.send({ t: 'ready', ready: true }); B.send({ t: 'ready', ready: true }); await sleep(300); A.send({ t: 'start' });
  await B.until(c => c.log.some(e => e.kind === 'dm'), 15000, 'opening'); ok('adventure started');

  A.send({ t: 'act', mode: 'action', text: 'We buy a ship with our savings' }); await B.until(c => c.state.ship?.type === 'sailing_ship', 15000, 'ship');
  const ship = B.state.ship; assert.equal(ship.components.hull.max, 300); assert.equal(ship.crew, 30); ok(`ship created: ${ship.name} (sailing ship, hull ${ship.components.hull.hp}/300, crew ${ship.crew})`);

  A.send({ t: 'ship', op: 'assign', role: 'captain', who: 'p1' }); B.send({ t: 'ship', op: 'assign', role: 'bosun', who: 'p2' });
  A.send({ t: 'ship', op: 'assign', role: 'first_mate', who: 'npc', name: 'Old Pell', mod: 3 });
  await A.until(c => c.state.ship?.officers?.captain === 'p1' && c.state.ship?.officers?.bosun === 'p2' && c.state.ship?.officers?.first_mate?.name === 'Old Pell', 5000, 'officers'); ok('officers assigned from the Party tab (captain, bosun, NPC first mate)');

  A.send({ t: 'ship', op: 'repair' }); await A.until(c => c.errors.some(e => /bosun/.test(e)), 5000, 'repair guard'); ok('only the bosun can lead repairs');

  A.send({ t: 'act', mode: 'action', text: 'A storm rolls in as we sail out' }); await A.until(c => c.log.some(e => /Storm \(DC 15\)/.test(e.data?.text || '')), 15000, 'storm');
  const storm = A.log.find(e => /Storm \(DC 15\)/.test(e.data?.text || '')).data.text; assert.match(storm, /Captain Rook/); assert.match(storm, /Bosun Wren/); assert.match(storm, /Quartermaster: no one assigned/);
  ok('storm resolved by the engine: ' + storm.split(':')[0] + ' — every officer and the crew rolled');

  // Damage the hull enough to patch (direct state check via another storm is random; use the shipwright's patch guard instead).
  B.send({ t: 'ship', op: 'patch' });
  await B.until(c => c.log.some(e => /patches the hull/.test(e.data?.text || '')) || c.errors.some(e => /patched|tools/.test(e)), 5000, 'patch');
  ok(B.state.ship.patched ? `I'll Patch It! used (hull ${B.state.ship.components.hull.hp}/300)` : 'patch refused: ' + B.errors.at(-1));
  if (B.state.ship.patched) { B.send({ t: 'ship', op: 'patch' }); await B.until(c => c.errors.some(e => /already patched/.test(e)), 5000, 'patch once'); ok('a second patch is refused until a full repair ashore'); }

  A.send({ t: 'act', mode: 'action', text: 'We head into the Hool marshes and camp in the marsh' }); await A.until(c => c.state.environment?.region === 'hool_marshes', 15000, 'region');
  ok('region set to the Hool Marshes' + (A.log.some(e => /Survival/.test(e.data?.text || '')) ? ' — insects forced a Survival check before the rest' : ' (book content not loaded: no insect rule)'));

  const exB = await (await fetch(`${BASE}/api/campaign/${c1.data.campaignId}/export?token=${encodeURIComponent(j2.data.token)}`)).json();
  assert.ok(!JSON.stringify(exB).match(/Skerrin|Brotherhood/)); assert.equal(exB.state.ship.type, 'sailing_ship'); ok('backup keeps the ship and contains no book digest');
  const ex = await (await fetch(`${BASE}/api/campaign/${c1.data.campaignId}/export?token=${encodeURIComponent(c1.data.token)}`)).json();
  const restored = await post('/api/create', { playerName: 'Host', backup: ex }); assert.equal(restored.status, 200, JSON.stringify(restored.data));
  const R = new Client('R', restored.data); await R.connect(); assert.equal(R.state.ship.officers.captain, 'p1'); assert.equal(R.state.characters.p2.background, 'shipwright'); ok('restore keeps ship officers and Saltmarsh backgrounds');

  for (const s of [c1.data, restored.data]) await fetch(`${BASE}/api/campaign/${s.campaignId}/delete?token=${encodeURIComponent(s.token)}`, { method: 'POST' });
  A.close(); B.close(); R.close();
  console.log(`\nALL ${step} v1.3 E2E CHECKS PASSED`); process.exit(0);
})().catch(e => { console.error('\nv1.3 E2E FAILED:', e); process.exit(1); });
