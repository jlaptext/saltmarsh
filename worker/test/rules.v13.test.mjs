// v1.3 rules: PHB + Ghosts of Saltmarsh backgrounds, Saltmarsh ties, ships and sea hazards, book monsters,
// bluerot, regional rules, appendix B items, private content separation and the v2 → v3 migration.
// Run: node test/rules.v13.test.mjs
import assert from 'node:assert/strict';
import * as E from '../../frontend/js/rules/engine.js';
import * as C from '../../frontend/js/rules/combat.js';
import * as S from '../../frontend/js/rules/ships.js';
import { BACKGROUNDS } from '../../frontend/js/rules/data.js';
import { MONSTERS } from '../../frontend/js/rules/monsters.js';
import { SALTMARSH_MAGIC_ITEMS } from '../../frontend/js/rules/saltmarsh.js';
import { viewFor, newState, migrateState } from '../src/state.js';
import { applyMutations } from '../src/mutations.js';
import { buildContext } from '../src/dm.js';
import { CONTENT } from '../src/content/index.js';
import * as STUB from '../src/content/book.stub.js';
import { playerShipAction } from '../src/sea.js';

let passed = 0; const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };
let seed = 11; const rng = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return 1 + (seed % n); };
const fixed = v => n => Math.min(n, v);
const BOOK = !!CONTENT.BOOK_LOADED;

function pc(extra = {}) {
  const base = { name: 'Tess', race: 'human', cls: 'fighter', background: 'sailor', alignment: 'Neutral Good', abilityMethod: 'standard', base: { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 }, skills: ['intimidation', 'survival'], fightingStyles: ['defense'], equipmentChoice: 0, portrait: { type: 'crest', color: '#335577', icon: 'sword' }, playerId: 'p1' };
  const v = E.validateCharacter({ ...base, ...extra }); return v;
}
function finished(extra) { const v = pc(extra); assert.ok(v.ok, v.errors.join('; ')); return E.finalizeNewCharacter(v.ch); }
function stateWith(...chars) { const st = newState({ campaignId: 'c', code: 'TEST', hostName: 'H' }); chars.forEach((c, i) => { c.playerId = 'p' + (i + 1); st.characters['p' + (i + 1)] = c; }); st.players.p2 = st.players.p2 || { name: 'P2' }; return st; }

// ---------------------------------------------------------------- backgrounds
t('all 12 PHB + urchin + 4 Saltmarsh backgrounds exist with correct sources', () => {
  for (const k of ['acolyte', 'charlatan', 'criminal', 'entertainer', 'folk_hero', 'guild_artisan', 'hermit', 'noble', 'outlander', 'sage', 'sailor', 'soldier', 'urchin']) assert.ok(BACKGROUNDS[k] && ['phb', 'srd'].includes(BACKGROUNDS[k].src), k);
  for (const k of ['fisher', 'marine', 'shipwright', 'smuggler']) assert.equal(BACKGROUNDS[k].src, 'gos', k);
  assert.deepEqual(BACKGROUNDS.fisher.skills, ['history', 'survival']);
  assert.deepEqual(BACKGROUNDS.marine.skills, ['athletics', 'survival']);
  assert.deepEqual(BACKGROUNDS.shipwright.skills, ['history', 'perception']);
  assert.deepEqual(BACKGROUNDS.smuggler.skills, ['athletics', 'deception']);
  assert.ok(BACKGROUNDS.coastal_fisher && BACKGROUNDS.cove_runner, 'old house versions kept for existing characters');
  assert.equal(Object.keys(BACKGROUNDS).at(-1), 'custom');
});

t('PHB tool choices are required and become proficiencies and named gear', () => {
  const bad = pc({ background: 'criminal', skills: ['athletics', 'survival'] }); assert.ok(!bad.ok && bad.errors.some(e => /gaming set/.test(e)));
  const ch = finished({ background: 'folk_hero', bgTools: ["Smith's tools"], skills: ['athletics', 'intimidation'] });
  assert.ok(ch.tools.includes("Smith's tools") && ch.tools.includes('Vehicles (land)'));
  assert.ok(ch.inventory.some(i => i.name === "Smith's tools"), 'artisan tools item renamed to the chosen tool');
  const ent = finished({ background: 'entertainer', bgTools: ['Lute'], skills: ['athletics', 'intimidation'] });
  assert.ok(ent.inventory.some(i => i.name === 'Lute') && ent.tools.includes('Disguise kit'));
  const wrong = pc({ background: 'guild_artisan', bgTools: ['Lute'], skills: ['athletics', 'survival'] }); assert.ok(!wrong.ok, 'an instrument is not an artisan tool');
});

t('Saltmarsh backgrounds: features, gear choices, ties and story', () => {
  const f = finished({ background: 'fisher', bgGear: ['wading_boots'], bgTie: 'owelands', bgStory: 'I wrestled a lobster the size of a dog.', languages: ['Common', 'Elvish'], skills: ['athletics', 'intimidation'] });
  assert.ok(f.inventory.some(i => i.key === 'wading_boots') && !f.inventory.some(i => i.key === 'fishing_lure'));
  assert.ok(f.inventory.some(i => i.key === 'fishing_tackle'));
  assert.equal(f.currency.gp, 10); assert.equal(f.bgTie, 'owelands'); assert.match(f.bgStory, /lobster/);
  const m = finished({ background: 'marine', skills: ['intimidation', 'perception'] }); assert.ok(m.tools.includes('Vehicles (water)') && m.tools.includes('Vehicles (land)'));
  const sm = finished({ background: 'smuggler', skills: ['intimidation', 'survival'] }); assert.equal(sm.currency.gp, 15); assert.ok(sm.inventory.some(i => i.key === 'fancy_vest'), 'first gear option is the default');
  const bogus = finished({ background: 'shipwright', bgTie: 'nonsense', skills: ['athletics', 'survival'] }); assert.equal(bogus.bgTie, 'eda', 'invalid tie falls back to the first option');
  const u = finished({ background: 'urchin', bgTie: 'gellan', skills: ['athletics', 'survival'] }); assert.equal(u.bgTie, 'gellan');
});

t('Saltmarsh background sources can be switched off by the host', () => {
  const v = E.validateCharacter({ ...pc({ background: 'marine', skills: ['intimidation', 'perception'] }).ch }, { settings: { sources: { gos: false } } });
  assert.ok(!v.ok && v.errors.some(e => /Ghosts of Saltmarsh|disabled/.test(e)));
});

// ---------------------------------------------------------------- ships
t('ship stat blocks match appendix A', () => {
  const g = S.SHIP_TYPES.galley; assert.equal(g.crew, 80); assert.equal(g.components.find(c => c.key === 'hull').hp, 500); assert.equal(g.components.find(c => c.key === 'hull').threshold, 20); assert.equal(g.components.filter(c => c.key.startsWith('ballista')).length, 4);
  const w = S.SHIP_TYPES.warship; assert.equal(w.crew, 40); assert.equal(w.passengers, 60); assert.equal(w.cargo, 200);
  const r = S.SHIP_TYPES.rowboat; assert.deepEqual([r.components[0].ac, r.components[0].hp, r.components[1].speed], [11, 50, 15]);
  const ss = S.SHIP_TYPES.sailing_ship; assert.equal(ss.components.find(c => c.key === 'helm').ac, 18); assert.equal(ss.components.find(c => c.key === 'sails').with, 60);
  assert.equal(S.SHIP_TYPES.longship.components.find(c => c.key === 'oars').needCrew, 20);
});

t('ship actions scale with crew; damage threshold; speed and pace drop with sail damage', () => {
  const s = S.newShip('galley', 'Test'); assert.equal(S.shipActions(s), 3); s.crew = 30; assert.equal(S.shipActions(s), 2); s.crew = 10; assert.equal(S.shipActions(s), 1); s.crew = 2; assert.equal(S.shipActions(s), 0);
  const w = S.newShip('warship', 'W');
  assert.equal(S.damageComponent(w, 'hull', 19).dealt, 0, 'below threshold 20');
  assert.equal(S.damageComponent(w, 'hull', 25).dealt, 25);
  assert.equal(S.damageComponent(w, 'hull', 50, 'poison').dealt, 0, 'ships are immune to poison');
  assert.equal(S.shipSpeed(w), 35); S.damageComponent(w, 'sails', 50); assert.equal(S.shipSpeed(w), 20, '−10 ft per 25 damage → sails 15, oars 20'); assert.equal(S.travelPace(w).mph, 3);
  w.crew = 10; assert.equal(S.componentSpeed(w, 'oars'), 0, 'oars need 20 crew');
  w.wind = 'with'; assert.equal(S.componentSpeed(w, 'sails'), 30, 'with the wind 50 − 20');
});

t('hazard group check uses officer modifiers, crew quality and the book result bands', () => {
  const cap = finished({ background: 'sailor', skills: ['intimidation', 'survival'] });
  const st = stateWith(cap); const s = S.newShip('sailing_ship', 'Gull'); st.ship = s;
  s.officers.captain = 'p1'; s.officers.first_mate = { name: 'Mate', mod: 3 }; s.officers.bosun = { name: 'Bosun', mod: 3 }; s.officers.quartermaster = { name: 'QM', mod: 3 };
  const all = S.resolveHazard(st, s, 'storm', 10, fixed(20)); assert.equal(all.result, 'total_success'); assert.equal(all.rolls.length, 5);
  const capRoll = all.rolls.find(r => r.role === 'captain'); const d = E.derive(cap); assert.equal(capRoll.mod, d.mods.int + d.pb, 'captain uses INT + vehicles (water) proficiency');
  const q0 = s.quality; const bad = S.resolveHazard(st, s, 'storm', 25, fixed(1)); assert.equal(bad.result, 'total_failure'); assert.equal(s.quality, q0 - 2); assert.ok(s.crew < 30, '10% washed overboard'); assert.ok(s.components.helm.hp < 50, 'components battered (the hull shrugs off 10 under its threshold)');
  s.officers.quartermaster = null; const g = S.groupCheck(st, s, S.HAZARDS.fog.checks, 15, fixed(20)); assert.ok(g.rolls.some(r => r.auto && !r.ok), 'missing officer fails automatically'); assert.equal(g.result, 'success');
});

t('repairs, morale, mutiny, shore leave, shipwright patch, upgrades, ship weapons and crashes', () => {
  const wright = finished({ background: 'shipwright', skills: ['athletics', 'survival'] });
  const st = stateWith(wright); const s = S.newShip('keelboat', 'Patchy'); st.ship = s; st.world.day = 5;
  S.damageComponent(s, 'hull', 60); const p = S.patchHull(st, s, 'p1'); assert.ok(p.ok); assert.equal(s.components.hull.hp, 40 + 5 * E.derive(wright).pb);
  assert.ok(!S.patchHull(st, s, 'p1').ok, 'only once until a full repair'); S.fullRepair(s); assert.equal(s.components.hull.hp, 100); assert.equal(s.patched, false);
  s.officers.bosun = { name: 'B', mod: 5 }; S.damageComponent(s, 'sails', 40); const r = S.repairDay(st, s, fixed(15)); assert.ok(r.ok); assert.ok(s.components.sails.hp > 60);
  s.quality = 2; s.officers.first_mate = { name: 'M', mod: 4 }; assert.ok(S.raiseMorale(st, s, fixed(15)).ok); assert.equal(s.quality, 3); assert.ok(!S.raiseMorale(st, s, fixed(20)).ok, 'once per day');
  s.quality = -3; s.officers.captain = null; const mt = S.mutinyCheck(st, s, fixed(5)); assert.ok(s.mutiny, mt.text); S.endMutiny(s, fixed(2)); assert.ok(!s.mutiny);
  s.quality = 1; assert.ok(S.shoreLeaveDay(s)); assert.equal(s.quality, 2); s.quality = 5; assert.ok(!S.shoreLeaveDay(s));
  const w = S.newShip('warship', 'Iron'); w.upgrades.push({ key: 'reinforced_hull' }); assert.equal(S.compMax(w, 'hull'), 1000);
  w.upgrades.push({ key: 'arcane_artillery', target: '*' }); const a = S.shipWeaponAttack(w, 'ballista_1', 15, fixed(10)); assert.equal(a.total, 18); assert.ok(a.hit && a.dmg >= 5);
  const c = S.crashShip(w, 'Huge', fixed(1)); assert.ok(!c.ok); assert.equal(c.to, 'ram'); assert.equal(c.creatureDC, 15);
});

t('DM ship op and player ship actions go through the server rules', () => {
  const st = stateWith(finished({ background: 'sailor', skills: ['intimidation', 'survival'] }), finished({ background: 'shipwright', skills: ['athletics', 'survival'], name: 'Wren' }));
  let r = applyMutations(st, [{ op: 'ship', kind: 'create', ship_type: 'sailing_ship', name: 'Salt Wyrm' }], { rng }); assert.equal(st.ship.type, 'sailing_ship'); assert.ok(r.events.some(e => /Salt Wyrm/.test(e.text)));
  r = applyMutations(st, [{ op: 'ship', kind: 'damage', component: 'hull', amount: 10 }], { rng }); assert.match(r.events[0].text, /threshold/);
  r = applyMutations(st, [{ op: 'ship', kind: 'officer', role: 'quartermaster', officer_name: 'Old Pell', officer_mod: 4 }], { rng }); assert.equal(st.ship.officers.quartermaster.name, 'Old Pell');
  assert.ok(playerShipAction(st, 'p1', { op: 'assign', role: 'captain', who: 'p1' }, rng).events); assert.equal(st.ship.officers.captain, 'p1');
  assert.ok(playerShipAction(st, 'p1', { op: 'repair' }, rng).error, 'only the bosun repairs');
  r = applyMutations(st, [{ op: 'ship', kind: 'hazard', hazard: 'fog', dc: 15 }], { rng }); assert.match(r.events[0].text, /Fog \(DC 15\)/);
  r = applyMutations(st, [{ op: 'ship', kind: 'upgrade', key: 'dragon_sails', choice: 'fire' }], { rng }); assert.equal(S.compAC(st.ship, 'sails'), 15);
  const before = st.ship.components.sails.hp; S.damageComponent(st.ship, 'sails', 20, 'fire'); assert.equal(st.ship.components.sails.hp, before - 10, 'dragon sails resist fire');
  st.ship.inPort = true; st.ship.quality = 0; applyMutations(st, [{ op: 'time', hours: 48 }], { rng }); assert.equal(st.ship.quality, 2, 'two days of shore leave');
  const v = viewFor(st, 'p2'); assert.equal(v.ship.name, 'Salt Wyrm');
});

// ---------------------------------------------------------------- book monsters, bluerot, regions, items
t('appendix C monsters are registered server-side (when the private book file is present)', () => {
  if (!BOOK) { assert.equal(STUB.BOOK_LOADED, false); return; }
  for (const k of ['sahuagin_blademaster', 'drowned_blade', 'koalinth', 'pirate_captain', 'maw_of_sekolah', 'thousand_teeth', 'juvenile_kraken', 'skum']) assert.ok(MONSTERS[k], k);
  assert.equal(MONSTERS.sahuagin_blademaster.ac, 20); assert.equal(MONSTERS.juvenile_kraken.cr, '14');
  assert.ok(MONSTERS.koalinth.traits.includes('martial_advantage'));
});

t('bluerot spreads from drowned ones, drains CON/CHA, and wechselkind are immune', () => {
  if (!BOOK) return;
  const human = finished({ background: 'sailor', skills: ['intimidation', 'survival'] });
  const wk = finished({ name: 'Doll', race: 'wechselkind', background: 'urchin', skills: ['athletics', 'perception'], languages: ['Common', 'Sylvan'], base: { str: 8, dex: 15, con: 14, int: 10, wis: 12, cha: 13 } });
  for (const c of [human, wk]) { c.maxHpBonus = 200; c.hp.max = E.derive(c).hpMax; c.hp.cur = c.hp.max; }
  const st = stateWith(human, wk); st.started = true;
  applyMutations(st, [{ op: 'start_combat', enemies: [{ monster: 'drowned_blade', count: 1 }] }], { rng });
  const foe = Object.values(st.combat.combatants).find(c => c.kind === 'enemy'); const blade = foe.atk[0];
  for (const pid of ['p1', 'p2']) { const tgt = st.combat.combatants[pid]; tgt.x = foe.x + 1; tgt.y = foe.y; C.__test.npcAttack(st, foe, tgt, blade, fixed(1)); }
  // fixed(1) makes attacks miss (natural 1); force hits with a high roll and failed saves via a sequence
  for (const pid of ['p1', 'p2']) { let first = true; const hitThenFail = n => { if (first) { first = false; return 20; } return 1; }; C.__test.npcAttack(st, foe, st.combat.combatants[pid], blade, hitThenFail); }
  assert.ok((human.diseases || []).includes('bluerot'), 'human infected');
  assert.ok(!(wk.diseases || []).includes('bluerot'), 'wechselkind immune to disease');
  st.combat = null; const r = applyMutations(st, [], { rng });
  assert.ok(human.abilityLoss?.set && human.abilityLoss.con >= 1); assert.equal(E.breathRounds(human), Infinity, 'bluerot lets you breathe water');
  const before = E.finalAbilities({ ...human, abilityLoss: null }).con; assert.equal(E.finalAbilities(human).con, Math.max(3, before - human.abilityLoss.con));
  const hp = human.hp.cur; human.hp.cur = 100; E.applyDamageToCharacter(human, 5, 'radiant'); human.hp.cur = hp;
  applyMutations(st, [{ op: 'disease', target: 'p1', key: 'bluerot', kind: 'cure' }], { rng }); assert.ok(!human.diseases.includes('bluerot')); assert.equal(human.abilityLoss, null);
});

t('regional rules: Hool Marshes insects, Drowned Forest spores, Dreadwood dreams', () => {
  if (!BOOK) return;
  const a = finished({ background: 'outlander', bgTools: ['Flute'], skills: ['intimidation', 'perception'], languages: ['Common', 'Elvish'] });
  const st = stateWith(a); a.hp.cur = 1;
  applyMutations(st, [{ op: 'environment', region: 'hool_marshes' }], { rng }); assert.equal(st.environment.region, 'hool_marshes');
  const r = applyMutations(st, [{ op: 'rest', kind: 'long' }], { rng: fixed(1) }); assert.ok(r.events.some(e => /DC 15/.test(e.text))); assert.equal(a.hp.cur, 1, 'failed Survival → no rest benefit');
  applyMutations(st, [{ op: 'rest', kind: 'long' }], { rng: fixed(20) }); assert.equal(a.hp.cur, a.hp.max);
  applyMutations(st, [{ op: 'environment', region: 'drowned_forest' }], { rng }); const max0 = E.derive({ ...a, hpMaxLoss: 0 }).hpMax;
  applyMutations(st, [{ op: 'rest', kind: 'long' }], { rng }); assert.equal(a.hpMaxLoss, a.level); assert.equal(a.hp.max, max0 - a.level);
  applyMutations(st, [{ op: 'environment', region: 'saltmarsh' }, { op: 'rest', kind: 'long' }], { rng }); assert.equal(a.hpMaxLoss, 0); assert.equal(a.hp.max, max0);
  applyMutations(st, [{ op: 'environment', region: 'dreadwood_deeps' }], { rng }); assert.equal(st.environment.light, 'dark');
  const d = applyMutations(st, [{ op: 'rest', kind: 'long' }], { rng: fixed(1) }); assert.ok(a.markedByDreadwood, 'a 1 on the dream roll marks the character'); assert.ok(d.events.some(e => /marked/.test(e.text)));
});

t('appendix B items: helm of underwater action grants swim, darkvision and water breathing when attuned', () => {
  assert.equal(SALTMARSH_MAGIC_ITEMS.length, 6);
  const ch = finished({ background: 'sailor', skills: ['intimidation', 'survival'] });
  ch.inventory.push(E.makeItem('helm_of_underwater_action'));
  assert.notEqual(E.breathRounds(ch), Infinity); ch.inventory.at(-1).attuned = true;
  assert.equal(E.breathRounds(ch), Infinity); assert.equal(E.derive(ch).swimSpeed, 30); assert.equal(E.derive(ch).darkvision, 60);
});

// ---------------------------------------------------------------- privacy + migration
t('DM context carries the book digest and tie details; player views never do', () => {
  const ch = finished({ background: 'hermit', bgTie: 'meeting', skills: ['athletics', 'perception'] });
  const st = stateWith(ch); st.world.location = 'hool_marsh';
  const ctx = buildContext(st, { recent: 'We head into the marsh', memories: [], refs: [], input: 'look around' });
  if (BOOK) { assert.match(ctx, /BOOK SETTING/); assert.match(ctx, /Skerrin/); assert.match(ctx, /HOOL MARSHES/); assert.match(ctx, /BACKGROUND TIES/); }
  const view = JSON.stringify(viewFor(st, 'p1')) + JSON.stringify(viewFor(st, 'p2'));
  assert.ok(!/Skerrin|Brotherhood/.test(view), 'no book secrets in player views'); assert.ok(!/DM:/.test(view));
  assert.ok(ctx.length < 56000);
});

t('v2 → v3 migration keeps old Fisher/Smuggler characters, adds map places and upgrades old ships', () => {
  const st = { version: 2, settings: {}, characters: { p1: { name: 'Old', background: 'fisher' }, p2: { name: 'Sly', background: 'smuggler' } }, drafts: { p1: { background: 'fisher' } }, ship: { name: 'Rusty', hp: 80, maxHp: 100, ac: 15, crew: ['Ned'], upgrades: ['tar'] }, locations: { seaton: { name: 'Seaton', x: 180, y: 260, discovered: true } }, world: { day: 1 } };
  migrateState(st);
  assert.equal(st.characters.p1.background, 'coastal_fisher'); assert.equal(st.characters.p2.background, 'cove_runner'); assert.equal(st.drafts.p1.background, 'coastal_fisher');
  assert.equal(st.ship.type, 'keelboat'); assert.equal(st.ship.components.hull.hp, 80); assert.deepEqual(st.ship.legacyCrew, ['Ned']);
  assert.equal(st.locations.seaton.x, 880); assert.ok(st.locations.dreadwood && st.locations.snapping_line); assert.equal(st.version, 3);
  migrateState(st); assert.equal(st.characters.p1.background, 'coastal_fisher', 'idempotent');
});

t('the content stub has the same shape as the private file', () => {
  for (const k of ['BOOK_LOADED', 'BOOK_MONSTERS', 'SETTING', 'TIE_DETAILS', 'REGIONS']) assert.ok(k in STUB, k);
});

console.log(`${passed} v1.3 rule tests passed${BOOK ? '' : ' (private book content not present — book-only checks skipped)'}`);
