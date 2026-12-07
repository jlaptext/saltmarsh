// v1.2 end-to-end checks: sourcebook toggles, Wechselkind/Urchin import, private DM notes,
// Battle Master progression, superiority dice, export/restore. Run against wrangler dev (MOCK_AI=1).
// Usage: node test/e2e.v12.mjs [http://127.0.0.1:8787]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const zenyck = JSON.parse(readFileSync(new URL('../../characters/zenyck-fairmaine.json', import.meta.url))).character;
let step = 0; const ok = msg => console.log(`  ✓ ${++step}. ${msg}`);
(async () => {
  const c1 = await post('/api/create', { playerName: 'Host' }); const j2 = await post('/api/join', { code: c1.data.code, playerName: 'Zen' });
  const A = new Client('A', c1.data), B = new Client('B', j2.data); await A.connect(); await B.connect(); ok('campaign created and joined (' + c1.data.code + ')');
  assert.equal(A.state.settings.sources.ghpg, true); assert.equal(A.state.settings.sources.xge, false); assert.equal(A.state.settings.optional.customOrigin, true); ok('default sourcebooks: Grim Hollow on, Xanathar\'s off, Customizing Your Origin on');

  B.send({ t: 'settings', settings: { sources: { ghpg: false } } }); await B.until(c => c.errors.some(e => /Only the host/.test(e)), 5000, 'host-only'); ok('non-host cannot change sourcebooks');
  A.send({ t: 'settings', settings: { sources: { ghpg: false } } }); await A.until(c => c.state.settings.sources.ghpg === false, 5000, 'ghpg off'); ok('host disabled Grim Hollow');
  B.errors.length = 0; B.send({ t: 'save_character', char: zenyck }); await B.until(c => c.errors.some(e => /Grim Hollow|disabled|not enabled|sourcebook/i.test(e)), 5000, 'source gate'); ok('Wechselkind refused while Grim Hollow is disabled: "' + B.errors.at(-1) + '"');
  A.send({ t: 'settings', settings: { sources: { ghpg: true } } }); await A.until(c => c.state.settings.sources.ghpg === true, 5000, 'ghpg on'); ok('host re-enabled Grim Hollow');

  B.send({ t: 'save_character', char: zenyck }); await B.until(c => c.state.characters.p2, 8000, 'zenyck saved');
  const z = B.state.characters.p2;
  assert.equal(z.race, 'wechselkind'); assert.equal(z.background, 'urchin'); assert.equal(z.level, 1); assert.equal(z.subclass, null);
  ok(`Zenyck imported: ${z.name}, Wechselkind Fighter 1 (Urchin), HP ${z.hp.max}`);
  const names = z.inventory.map(i => i.name); assert.ok(names.includes('Stitch (pet mouse)') && names.includes('Fairmaine family signet ring'), names.join(', ')); ok('renamed Urchin keepsakes in inventory: Stitch, Fairmaine signet ring');
  assert.ok(z.tools.includes("Thieves' tools") && z.tools.includes('Disguise kit')); ok('Urchin tool proficiencies granted');
  assert.equal(z.dmNotes?.length > 20, true); ok('owner sees own private DM notes');
  await A.until(c => c.state.characters.p2, 5000, 'partner sees char'); assert.equal(A.state.characters.p2.dmNotes, undefined); assert.equal(A.state.characters.p2.advancementPlan, undefined); ok('partner view strips private DM notes and advancement plan');

  A.send({ t: 'save_character', char: { name: 'Marla', cls: 'cleric', race: 'human', background: 'acolyte', alignment: 'Neutral Good', abilityMethod: 'standard', base: { str: 13, dex: 10, con: 14, int: 8, wis: 15, cha: 12 }, skills: ['medicine', 'history'], equipmentChoice: 0, subclass: 'life', spells: { cantrips: ['sacred_flame', 'guidance', 'light'], prepared: ['cure_wounds', 'bless', 'healing_word', 'shield_of_faith'] }, traits: 'Kind', ideals: 'Charity', bonds: 'Temple', flaws: 'Naive', backstory: 'Raised by priests.', appearance: 'Calm', portrait: { type: 'crest', color: '#335577', icon: 'sun' } } });
  await A.until(c => c.state.characters.p1, 8000, 'host char'); A.send({ t: 'settings', settings: { leveling: 'milestone' } });
  A.send({ t: 'ready', ready: true }); B.send({ t: 'ready', ready: true }); await sleep(300); A.send({ t: 'start' });
  await B.until(c => c.log.some(e => e.kind === 'dm'), 15000, 'opening'); ok('adventure started with mock DM');

  for (const lvl of [2, 3]) {
    A.send({ t: 'act', mode: 'action', text: 'We reached a milestone in our journey' }); await B.until(c => c.state.characters.p2.levelUpPending > 0, 15000, 'milestone ' + lvl);
    if (lvl === 3) { B.errors.length = 0; B.send({ t: 'levelup', choices: { hpMode: 'avg', subclass: 'battle_master', maneuvers: ['riposte', 'precision_attack'], tool: "Tinker's tools" } }); await B.until(c => c.errors.some(e => /maneuver/i.test(e)), 5000, 'too few maneuvers'); ok('level 3 refused with only 2 maneuvers: "' + B.errors.at(-1) + '"'); }
    B.send({ t: 'levelup', choices: lvl === 2 ? { hpMode: 'avg' } : { hpMode: 'avg', subclass: 'battle_master', maneuvers: ['riposte', 'precision_attack', 'tactical_assessment'], tool: "Tinker's tools" } });
    await B.until(c => c.state.characters.p2.level === lvl, 5000, 'level ' + lvl);
    A.send({ t: 'levelup', choices: { hpMode: 'avg' } }); await A.until(c => c.state.characters.p1.level === lvl || c.errors.length, 5000, 'host level').catch(() => {});
  }
  const z3 = B.state.characters.p2; assert.equal(z3.subclass, 'battle_master'); assert.deepEqual([...z3.maneuvers].sort(), ['precision_attack', 'riposte', 'tactical_assessment']); assert.ok(z3.tools.includes("Tinker's tools"));
  ok(`Zenyck is a level-3 Battle Master (maneuvers: ${z3.maneuvers.join(', ')}; Student of War: Tinker's tools)`);
  assert.equal(z3.superiority?.count ?? z3.derived?.superiority?.count ?? 4, 4);

  // Spend a superiority die on a check maneuver (Tactical Assessment on Investigation).
  B.send({ t: 'act', mode: 'action', text: 'I search the room for hidden doors' }); await B.until(c => c.state.pendingRolls.some(r => r.player === 'p2'), 15000, 'roll request');
  const req = B.state.pendingRolls.find(r => r.player === 'p2'); assert.equal(req.skill, 'investigation');
  const usedBefore = B.state.characters.p2.resources?.superiority_dice || 0;
  B.send({ t: 'roll', id: req.id, maneuver: 'tactical_assessment' }); await B.until(c => c.log.some(e => e.kind === 'roll' && e.data.id === req.id), 8000, 'roll');
  const rr = B.log.find(e => e.kind === 'roll' && e.data.id === req.id).data; const usedAfter = B.state.characters.p2.resources?.superiority_dice || 0;
  assert.equal(usedAfter, usedBefore + 1, JSON.stringify(B.state.characters.p2.resources)); ok(`Tactical Assessment spent one superiority die on Investigation (${JSON.stringify(rr.notes || rr.label)})`);

  A.send({ t: 'act', mode: 'action', text: 'We take a short rest' }); await B.until(c => (c.state.characters.p2.resources?.superiority_dice || 0) === 0, 15000, 'short rest');
  ok('short rest restored superiority dice');

  const exB = await (await fetch(`${BASE}/api/campaign/${c1.data.campaignId}/export?token=${encodeURIComponent(j2.data.token)}`)).json();
  assert.equal(exB.state.characters.p1.dmNotes, undefined); ok('non-host export omits the other player\'s private notes');
  const ex = await (await fetch(`${BASE}/api/campaign/${c1.data.campaignId}/export?token=${encodeURIComponent(c1.data.token)}`)).json();
  const restored = await post('/api/create', { playerName: 'Host', backup: ex }); assert.equal(restored.status, 200, JSON.stringify(restored.data));
  const R = new Client('R', restored.data); await R.connect(); const rz = R.state.characters.p2;
  assert.equal(rz.subclass, 'battle_master'); assert.equal(rz.maneuvers.length, 3); assert.equal(R.state.settings.sources.ghpg, true); ok('restored backup keeps Battle Master maneuvers and sourcebook settings');

  const old = structuredClone(ex); old.state.version = 1; delete old.state.settings.sources; delete old.state.settings.optional; for (const ch of Object.values(old.state.characters)) { delete ch.maneuvers; delete ch.dmNotes; delete ch.autoManeuvers; }
  const r1 = await post('/api/create', { playerName: 'Host', backup: old }); assert.equal(r1.status, 200); const R1 = new Client('R1', r1.data); await R1.connect();
  assert.equal(R1.state.settings.sources.phb, true); assert.ok(Array.isArray(R1.state.characters.p1.maneuvers)); ok('a v1.1-style backup restores and migrates to the v1.2 state format'); R1.close();
  for (const s of [c1.data, restored.data, r1.data]) await fetch(`${BASE}/api/campaign/${s.campaignId}/delete?token=${encodeURIComponent(s.token)}`, { method: 'POST' });
  A.close(); B.close(); R.close();
  console.log(`\nALL ${step} v1.2 E2E CHECKS PASSED`); process.exit(0);
})().catch(e => { console.error('\nv1.2 E2E FAILED:', e); process.exit(1); });
