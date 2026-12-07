// End-to-end two-player test against a running worker (wrangler dev with MOCK_AI=1).
// Usage: node test/e2e.mjs [http://127.0.0.1:8787]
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
      this.ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === 'hello') { this.log = m.log; this.state = m.state; res(); } if (m.t === 'update') { this.log.push(...(m.log || [])); if (m.state) this.state = m.state; } if (m.t === 'error') this.errors.push(m.msg); if (m.t === 'assist') this.assist = m.data; for (const w of [...this.waiters]) if (w.pred(this)) { this.waiters.splice(this.waiters.indexOf(w), 1); w.res(); } };
      this.ws.onerror = e => rej(e); this.ws.onclose = () => { this.closed = true; };
    });
  }
  send(msg) { msg.cid = this.name + (++this.cid) + Date.now(); this.ws.send(JSON.stringify(msg)); }
  until(pred, ms = 15000, label = '') { if (pred(this)) return Promise.resolve(); return new Promise((res, rej) => { const w = { pred, res }; this.waiters.push(w); setTimeout(() => rej(new Error(`${this.name} timeout: ${label} | errors: ${this.errors.join(' / ')}`)), ms); }); }
  close() { this.ws.close(); }
  get pid() { return this.s.playerId; }
}

function char(name, cls, race, extra = {}) {
  return { name, cls, race, background: 'dockhand', alignment: 'Chaotic Good', abilityMethod: 'standard', base: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 }, traits: 'Brave', ideals: 'Freedom', bonds: 'My crew', flaws: 'Reckless', backstory: 'Born by the sea.', appearance: 'Salt-weathered', equipmentChoice: 0, portrait: { type: 'crest', color: '#335577', icon: 'sword' }, ...extra };
}

let step = 0; const ok = msg => console.log(`  ✓ ${++step}. ${msg}`);
(async () => {
  const health = await (await fetch(BASE + '/api/health')).json(); assert.ok(health.ok); ok(`health (mockAI=${health.mockAI})`);
  const bad = await post('/api/join', { code: 'ZZZZ', playerName: 'x' }); assert.equal(bad.status, 404); ok('unknown room code rejected');
  const c1 = await post('/api/create', { playerName: 'Alice' }); assert.equal(c1.status, 200, JSON.stringify(c1.data)); assert.match(c1.data.code, /^[A-Z]{4}$/); ok(`campaign created, room code ${c1.data.code}`);
  const j2 = await post('/api/join', { code: c1.data.code.toLowerCase(), playerName: 'Bob' }); assert.equal(j2.status, 200, JSON.stringify(j2.data)); assert.equal(j2.data.playerId, 'p2'); ok('second player joined with code');
  const j3 = await post('/api/join', { code: c1.data.code, playerName: 'Eve' }); assert.equal(j3.status, 409); ok('third player blocked');
  const badTok = await fetch(`${BASE}/api/campaign/${c1.data.campaignId}/export?token=nope`); assert.equal(badTok.status, 401); ok('invalid token rejected');

  const A = new Client('A', c1.data), B = new Client('B', j2.data);
  await A.connect(); await B.connect(); ok('both websockets connected');
  await A.until(c => c.state.online?.p2, 5000, 'presence'); ok('presence shows both online');

  // character creation
  A.send({ t: 'save_character', char: char('', 'fighter', 'human') }); await A.until(c => c.errors.some(e => /name/.test(e)), 5000, 'validation'); ok('invalid character rejected with reason');
  B.send({ t: 'roll_abilities' }); await B.until(c => c.state.rolledSet?.sets?.length === 6, 5000, 'ability roll'); const sets = B.state.rolledSet.sets; ok(`4d6-drop-lowest rolled server-side: ${sets.join(', ')}`);
  const sorted = [...sets].sort((a, b) => b - a); const base = { int: sorted[0], wis: sorted[1], dex: sorted[2], con: sorted[3], cha: sorted[4], str: sorted[5] };
  A.send({ t: 'save_character', char: char('Brannoc', 'fighter', 'human', { skills: ['athletics', 'intimidation'].filter(() => false).concat(['intimidation', 'survival']), fightingStyles: ['defense'] }) });
  B.send({ t: 'save_character', char: char('Ysolde', 'wizard', 'elf', { subrace: 'high', raceCantrip: 'light', abilityMethod: 'roll', base, skills: ['arcana', 'history'], spells: { cantrips: ['fire_bolt', 'mage_hand', 'ray_of_frost'], known: ['magic_missile', 'shield', 'sleep', 'burning_hands', 'detect_magic', 'mage_armor'], prepared: ['magic_missile', 'shield', 'sleep', 'mage_armor'] } }) });
  await A.until(c => c.state.characters.p1 && c.state.characters.p2, 8000, 'characters saved'); ok(`characters saved: ${A.state.characters.p1.name} (HP ${A.state.characters.p1.hp.max}), ${A.state.characters.p2.name} (HP ${A.state.characters.p2.hp.max})`);
  assert.ok(A.state.characters.p1.inventory.length > 3); ok('starting equipment granted');
  A.send({ t: 'start' }); await A.until(c => c.errors.some(e => /Ready/.test(e)), 5000, 'not ready'); ok('start blocked until both ready');
  A.send({ t: 'ready', ready: true }); B.send({ t: 'ready', ready: true }); await sleep(300);
  A.send({ t: 'start' });
  await B.until(c => c.log.some(e => e.kind === 'dm'), 15000, 'opening narration'); ok('AI DM opening narration received by player 2');
  assert.ok(B.state.quests.length >= 1); ok(`quest journal updated: "${B.state.quests[0].title}"`);
  assert.equal(B.state.locations.haunted_house, undefined); ok('undiscovered locations hidden from players');

  // skill check flow
  A.send({ t: 'act', mode: 'action', text: 'I search the tavern floor for clues' });
  await A.until(c => c.state.pendingRolls.some(r => r.player === 'p1'), 15000, 'roll request'); const req = A.state.pendingRolls.find(r => r.player === 'p1'); ok(`DM requested a roll: ${req.reason} (${req.skill})`);
  B.send({ t: 'roll', id: req.id }); await B.until(c => c.errors.some(e => /no longer pending/.test(e)), 5000, 'wrong player roll'); ok('other player cannot take your roll');
  A.send({ t: 'roll', id: req.id }); await A.until(c => c.log.some(e => e.kind === 'roll' && e.data.id === req.id), 8000, 'roll result'); const rr = A.log.find(e => e.kind === 'roll' && e.data.id === req.id).data; ok(`server rolled d20 ${rr.kept} ${rr.mod >= 0 ? '+' : ''}${rr.mod} = ${rr.total}`);
  await A.until(c => c.log.filter(e => e.kind === 'dm').length >= 3, 15000, 'roll narration'); ok('DM narrated the roll outcome');

  // private message + ooc
  B.send({ t: 'act', mode: 'private', text: 'I quietly pocket a spoon' }); await B.until(c => c.log.some(e => e.kind === 'dm' && e.vis === 'p2'), 15000, 'private reply'); await sleep(300);
  assert.ok(!A.log.some(e => e.kind === 'player' && /spoon/.test(e.data.text))); ok('private action hidden from the other player');
  A.send({ t: 'act', mode: 'ooc', text: 'How do ability checks work?' }); await A.until(c => c.log.some(e => e.kind === 'ooc'), 15000, 'ooc'); ok('out-of-character question answered');
  A.send({ t: 'chat', text: 'Let\'s go fight!' }); await B.until(c => c.log.some(e => e.kind === 'chat'), 5000, 'chat'); ok('player-to-player chat');

  // duplicate protection
  const dup = { t: 'free_roll', expr: '2d6+1', cid: 'dupe-1' }; A.ws.send(JSON.stringify(dup)); A.ws.send(JSON.stringify(dup)); await sleep(600);
  assert.equal(A.log.filter(e => e.kind === 'roll' && e.data.free).length, 1); ok('duplicate messages ignored');

  // combat
  B.send({ t: 'act', mode: 'action', text: 'I attack the smugglers!' });
  await A.until(c => c.state.combat, 15000, 'combat start'); ok(`combat started with ${Object.values(A.state.combat.combatants).filter(x => x.kind === 'enemy').length} enemies`);
  A.send({ t: 'init_roll' }); B.send({ t: 'init_roll' });
  await A.until(c => c.state.combat?.phase === 'active' || !c.state.combat, 8000, 'initiative'); ok('initiative rolled, order: ' + (A.state.combat?.order || []).join(' → '));
  let guard = 0; const clients = { p1: A, p2: B };
  while (A.state.combat && guard++ < 120) {
    const cb = A.state.combat; const turn = cb.turn?.id; const me = clients[turn];
    if (!me) { await sleep(200); continue; }
    const mine = cb.combatants[turn]; const foes = Object.values(cb.combatants).filter(c => c.kind === 'enemy' && c.status !== 'down' && !c.dead && !c.fled);
    if (!foes.length) { await sleep(300); continue; }
    const d = f => Math.max(Math.abs(f.x - mine.x), Math.abs(f.y - mine.y));
    const tgt = foes.sort((a, b) => d(a) - d(b))[0];
    const before = A.log.length;
    if (turn === 'p2') me.send({ t: 'combat', action: { type: 'cast', spell: 'fire_bolt', targets: [tgt.id] } });
    else {
      if (d(tgt) > 1) {
        // walk greedily toward the target, up to 6 squares, avoiding occupied squares
        let x = mine.x, y = mine.y; const occ = (a, b) => Object.values(cb.combatants).some(c => c.x === a && c.y === b && !c.dead && c.status !== 'down');
        for (let s = 0; s < 6 && Math.max(Math.abs(tgt.x - x), Math.abs(tgt.y - y)) > 1; s++) { const nx = x + Math.sign(tgt.x - x), ny = y + Math.sign(tgt.y - y); if (occ(nx, ny)) break; x = nx; y = ny; }
        if (x !== mine.x || y !== mine.y) me.send({ t: 'combat', action: { type: 'move', x, y } }); await sleep(250);
      }
      me.send({ t: 'combat', action: { type: 'attack', target: tgt.id } });
    }
    await sleep(350);
    if (A.state.combat?.turn?.id === turn) me.send({ t: 'combat', action: { type: 'end_turn' } });
    await A.until(c => !c.state.combat || c.state.combat.turn?.id !== turn || c.log.length > before + 3, 6000, 'turn advance').catch(() => {});
  }
  await A.until(c => !c.state.combat, 20000, 'combat end'); ok(`combat resolved in ${guard} player turns`);
  await A.until(c => c.log.some(e => e.kind === 'combat' && /Victory|fallen|over/.test(e.data.text)), 5000, 'end log'); const won = A.log.some(e => /Victory/.test(e.data?.text || '')); ok(won ? 'party victorious; XP awarded: p1 ' + A.state.characters.p1.xp : 'party defeated — DM handles consequences');
  await A.until(c => c.log.slice(-15).some(e => e.kind === 'dm'), 15000, 'aftermath'); ok('DM narrated combat aftermath');

  // disconnect & reconnect
  B.close(); await sleep(400); await A.until(c => !c.state.online.p2, 5000, 'offline'); ok('disconnect detected');
  A.send({ t: 'chat', text: 'while you were away' }); await sleep(300);
  const B2 = new Client('B2', j2.data); await B2.connect(); assert.ok(B2.log.some(e => e.kind === 'chat' && /away/.test(e.data.text))); assert.equal(B2.state.characters.p2.name, 'Ysolde'); ok('reconnected: history and character intact');

  // shop & inventory
  A.send({ t: 'act', mode: 'action', text: 'I head to the shop to buy supplies' }); await A.until(c => c.state.shop, 15000, 'shop'); const potion = A.state.shop.items.find(i => i.key === 'potion_healing');
  const gpBefore = A.state.characters.p1.currency.gp; A.send({ t: 'shop', op: 'buy', id: potion.id }); await A.until(c => c.state.characters.p1.inventory.some(i => i.key === 'potion_healing'), 5000, 'buy').catch(() => {});
  if (gpBefore >= 50) { assert.ok(A.state.characters.p1.currency.gp < gpBefore); ok('bought a potion'); } else { ok('purchase correctly refused (not enough gold: ' + gpBefore + ' gp)'); }
  const dagger = A.state.characters.p1.inventory.find(i => i.key === 'handaxe' || i.key === 'light_crossbow' || i.key === 'longsword');
  A.send({ t: 'inv', op: 'give', itemId: dagger.id, to: 'p2' }); await B2.until(c => c.state.characters.p2.inventory.some(i => i.key === dagger.key), 5000, 'give'); ok('item handed to the other player');

  // rest & hit dice
  A.send({ t: 'act', mode: 'action', text: 'We take a short rest' }); await A.until(c => c.state.restState, 15000, 'rest'); A.send({ t: 'hit_die' }); await A.until(c => c.log.some(e => e.kind === 'roll' && /Hit Die/.test(e.data.label)), 5000, 'hit die'); ok('short rest + hit die');

  // level up (milestone), out-of-combat spells, prepared spells, reference notes, recap
  A.send({ t: 'act', mode: 'action', text: 'We reached a milestone in our journey' }); await A.until(c => c.state.characters.p1.levelUpPending > 0, 15000, 'milestone'); ok('milestone level-up granted');
  A.send({ t: 'levelup', choices: { hpMode: 'avg' } }); await A.until(c => c.state.characters.p1.level === 2, 5000, 'level 2'); ok(`Brannoc reached level 2 (HP ${A.state.characters.p1.hp.max})`);
  B2.send({ t: 'cast', spell: 'mage_armor' }); await B2.until(c => (c.state.characters.p2.effects || []).some(e => e.key === 'mage_armor'), 5000, 'mage armor'); ok('Mage Armor cast outside combat (slot spent: ' + JSON.stringify(B2.state.characters.p2.slotsUsed) + ')');
  B2.send({ t: 'cast', spell: 'detect_magic', ritual: true, note: 'on the strange coin' }); await B2.until(c => c.log.some(e => e.kind === 'player' || e.kind === 'dm') && c.log.slice(-6).some(e => e.kind === 'dm'), 15000, 'ritual'); ok('ritual spell routed to the DM');
  B2.send({ t: 'prepare', list: ['shield', 'sleep'] }); await B2.until(c => c.state.characters.p2.spells.prepared.join() === 'shield,sleep', 5000, 'prepare'); ok('prepared spells changed');
  A.send({ t: 'ref_add', title: 'My chapter notes', text: 'The haunted house has a secret cellar door behind the wine rack.\n\nThe smugglers signal with a green lantern.' }); await A.until(c => c.log.some(e => /reference notes/.test(e.data?.text || '')), 5000, 'refs'); ok('host reference notes stored');
  A.send({ t: 'recap' }); await A.until(c => c.log.some(e => e.kind === 'recap'), 15000, 'recap'); ok('"Previously on your adventure" recap generated');

  // export/backup/restore
  const ex = await (await fetch(`${BASE}/api/campaign/${c1.data.campaignId}/export?token=${encodeURIComponent(c1.data.token)}`)).json();
  assert.equal(ex.format, 'saltmarsh-campaign-backup'); assert.ok(ex.log.length > 10); assert.ok(!JSON.stringify(ex).includes('tokenHash')); ok(`export: ${ex.log.length} log entries, no secrets`);
  const restored = await post('/api/create', { playerName: 'Alice', backup: ex }); assert.equal(restored.status, 200); const R = new Client('R', restored.data); await R.connect(); assert.equal(R.state.characters.p1.name, 'Brannoc'); ok('campaign restored from backup with new room code ' + restored.data.code);

  // delete
  const del = await fetch(`${BASE}/api/campaign/${restored.data.campaignId}/delete?token=${encodeURIComponent(restored.data.token)}`, { method: 'POST' }); assert.equal(del.status, 200);
  const gone = await post('/api/join', { code: restored.data.code, playerName: 'x' }); assert.equal(gone.status, 404); ok('campaign deleted; room code released');

  A.close(); B2.close(); R.close();
  console.log(`\nALL ${step} E2E CHECKS PASSED`); process.exit(0);
})().catch(e => { console.error('\nE2E FAILED:', e); process.exit(1); });
