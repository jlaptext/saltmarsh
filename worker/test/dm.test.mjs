// Tests the Workers AI binding with a stubbed AI.run, plus prompt assembly and mutation safety.
import assert from 'node:assert/strict';
import { runDM, buildContext, SYSTEM_PROMPT, DM_TOOL, estimateCost, DEFAULT_MODEL, summarize, recap, characterAssist, isMock, callWorkersAI } from '../src/dm.js';
import { newState } from '../src/state.js';
import { applyMutations } from '../src/mutations.js';
import * as E from '../../frontend/js/rules/engine.js';

const rng = n => 1 + Math.floor(Math.random() * n);
const st = newState({ campaignId: 'x', code: 'TEST', hostName: 'A' });
const c = E.newCharacter('p1'); Object.assign(c, { name: 'Rook', cls: 'rogue', race: 'halfling', skills: ['stealth', 'acrobatics', 'investigation', 'sleight_of_hand'], expertise: ['stealth', 'investigation'], background: 'dockhand' });
const v = E.validateCharacter(c); assert.ok(v.ok, v.errors.join()); st.characters.p1 = E.finalizeNewCharacter(v.ch);

let captured;
const env = { AI: { run: async (model, body) => {
  captured = { model, body };
  return { response: { narration: 'The door creaks.', roll_requests: [{ player: 'p1', type: 'skill', skill: 'perception', dc: 13, reason: 'listen' }], mutations: [{ op: 'npc', name: 'Old Wen', role: 'fisher', attitude: 'wary' }] }, usage: { prompt_tokens: 3000, completion_tokens: 200 } };
} }, DM_MODEL: DEFAULT_MODEL, MOCK_AI: '0' };
const ctx = { recent: 'DM: hello', memories: [{ text: 'Rook owes Wen 5 gp' }], refs: [{ title: 'Notes', text: 'The house has a cellar.' }], input: 'Rook (action): I listen at the door', event: { type: 'actions' } };
const r = await runDM(env, st, ctx);
assert.equal(r.result.narration, 'The door creaks.');
assert.equal(captured.model, DEFAULT_MODEL);
assert.equal(captured.body.response_format.type, 'json_schema');
assert.deepEqual(captured.body.response_format.json_schema, DM_TOOL.input_schema);
assert.equal(captured.body.max_tokens, 1200);
assert.equal(captured.body.stream, false);
const prompt = captured.body.messages[1].content; assert.ok(prompt.includes('Rook')); assert.ok(prompt.includes('ENCOUNTER BUDGET')); assert.ok(prompt.includes('owes Wen'));
assert.equal(r.usage.input_tokens, 3000); assert.equal(r.usage.output_tokens, 200);
assert.ok(Math.abs(estimateCost(env, r.usage, DEFAULT_MODEL) - 0.0013296) < 1e-9);
let calls = 0;
const bad = { ...env, AI: { run: async () => { calls++; return {response: '{bad json', usage: {prompt_tokens: 10, completion_tokens: 8}}; } } };
await assert.rejects(() => runDM(bad, st, ctx), e => e.aiUsage.output_tokens === 8 && e.aiModel === DEFAULT_MODEL);
assert.equal(calls, 1);
await assert.rejects(() => runDM({...env, AI: {run: async () => ({response: {narration: 'bad', mutations: 'not an array'}})}}, st, ctx), /Invalid structured AI output/);
assert.equal(isMock({}), false); assert.equal(isMock({MOCK_AI: '1'}), true);
await assert.rejects(() => runDM({MOCK_AI: '0'}, st, ctx), /binding missing/);
const summary = await summarize({...env, AI: {run: async () => ({response: JSON.stringify({chronicle: 'Rook listened.', facts: [{text: 'Wen is wary.'}]})})}}, st, 'DM: The door creaks.');
assert.equal(summary.chronicle, 'Rook listened.'); assert.equal(summary.facts.length, 1); assert.equal(summary.usage.estimated, true);
const rec = await recap({...env, AI: {run: async () => ({choices: [{message: {content: 'Previously, you arrived.'}, finish_reason: 'stop'}], usage: {prompt_tokens: 10, completion_tokens: 5}})}}, st, 'recent');
assert.equal(rec.text, 'Previously, you arrived.');
const assist = await characterAssist({...env, MOCK_AI: '1'}, 'a bard');
const liveAssist = await characterAssist({...env, AI: {run: async () => ({response: assist.result})}}, 'a bard');
assert.equal(liveAssist.result.name, assist.result.name);
await assert.rejects(() => callWorkersAI(env, {model: DEFAULT_MODEL, system: 'x'.repeat(57000), messages: [], maxTokens: 10}), /safety limit/);
console.log(`  Workers AI DM, summaries, recaps, character assistance, usage, malformed output, context limit, missing binding passed`);

// Mutation safety: duplicate unique items, dead NPC revival, bad dice, unknown ops, clamping
const res = applyMutations(st, [
  { op: 'give_item', target: 'p1', name: 'Coral Crown', magic: { attunement: true, rarity: 'rare', quest: true } },
  { op: 'give_item', target: 'p1', name: 'Coral Crown', magic: { attunement: true, rarity: 'rare', quest: true } },
  { op: 'npc', name: 'Sanbalet', status: 'dead' }, { op: 'npc', name: 'Sanbalet', status: 'alive' },
  { op: 'damage', target: 'p1', dice: '1d4+abc' }, { op: 'heal', target: 'p1', amount: 99999 }, { op: 'xp', amount: 999999 },
  { op: 'hack_server' }, { op: 'currency', target: 'p1', gp: -999999 }, { op: 'location', key: 'haunted_house', discovered: true },
  { op: 'start_combat', enemies: [{ monster: 'nonexistent' }] }, { op: 'quest', title: 'Find Wen', objective: 'Ask at the docks' }, { op: 'quest', title: 'Find Wen', done: 'Ask at the docks', status: 'completed' },
], { rng });
const crowns = st.characters.p1.inventory.filter(i => i.name === 'Coral Crown').length; assert.equal(crowns, 1);
assert.equal(st.npcs.sanbalet.status, 'dead'); assert.ok(st.characters.p1.xp <= 20000); assert.ok(st.characters.p1.currency.gp >= 0);
assert.ok(st.locations.haunted_house.discovered); assert.equal(st.combat, null); assert.equal(st.quests[0].status, 'completed'); assert.ok(st.quests[0].objectives[0].done);
assert.ok(res.flags.errors.length >= 3, res.flags.errors.join(' | '));
console.log('  mutation guard errors (expected):', res.flags.errors.length);
console.log('dm tests passed');
