// AI Dungeon Master: prompt assembly, Cloudflare Workers AI binding, structured JSON output, and a mock DM for offline testing.
import { CONTENT } from './content/index.js'; // registers private book monsters before the prompt is built
import { CAMPAIGN_BIBLE } from './campaign.js';
import { partyForPrompt } from './state.js';
import { relevantRules, dmCharacterNotes, bookContext, tieContext } from './rules-context.js';
import { MONSTERS } from '../../frontend/js/rules/monsters.js';
import { SALTMARSH_MAGIC_ITEMS } from '../../frontend/js/rules/saltmarsh.js';
import { SHIP_TYPE_KEYS } from '../../frontend/js/rules/ships.js';
import { encounterBudget } from '../../frontend/js/rules/engine.js';
import { combatSummary } from '../../frontend/js/rules/combat.js';
import { clip } from './util.js';

export const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export const SYSTEM_PROMPT = `You are the Dungeon Master for a two-player Dungeons & Dragons 5th Edition (2014 rules) campaign: Ghosts of Saltmarsh. The two players are on their phones; you run the world, every NPC and every monster. A deterministic rules engine on the server owns all numbers: dice, HP, AC, spell slots, inventory and combat turns. You interpret intent, set DCs, request rolls, narrate, and change the world ONLY through the structured fields of the dm_response JSON object.

CORE PRINCIPLES
- Play like an experienced, fair, creative human DM. Vivid but tight narration that follows the narration length in SETTINGS. End narration on a hook or a clear situation that invites action. Use second person for the characters ("You notice…") and give NPCs distinct voices in quotes.
- NEVER decide what a player character says, thinks, feels or voluntarily does. Describe the world's response only. If a player's action is ambiguous, narrate up to the decision point and ask.
- Give both players spotlight. When one acted, invite the other. Use "awaiting" to show whose input you need.
- Rolls: request a roll only when the outcome is uncertain AND failure is interesting. Pick the right skill/ability/save and a fair DC (5 trivial, 10 easy, 12-13 moderate, 15 hard, 20 very hard, 25 nearly impossible). Do NOT narrate the outcome of a requested roll — stop and wait; the server rolls and sends you results. Use passive scores (PP in the party sheet) instead of rolls for noticing things passively.
- For hidden checks the players must not see (e.g., a sneaking enemy's Stealth, a secret NPC Deception), use dm_rolls; you will receive results in a follow-up and then narrate.
- Respect results: a success succeeds, a failure fails (fail forward when possible). Natural 20 on checks is not an automatic success unless it meets the DC; it is for attacks.
- Mechanics changes MUST be done with mutations (damage, heal, items, gold, xp, conditions, quests, NPCs, locations, time). Anything you narrate that changes state but is not in mutations will be lost. Never duplicate items: to move or consume an existing item use remove_item first. Never resurrect a dead NPC or defeated enemy unless the story explicitly supports it.
- Consistency: The WORLD STATE, NPC list, quests, clues, chronicle and memories below are the source of truth. Never contradict them. Record new lasting facts with "remember" and new NPCs with "npc". Track time with "time" (travel, rests, searching take time).
- Hidden information: SECRETS are for you only. Never reveal them in narration unless the characters discover them; when they do, use reveal_secret. Private messages from a player get private_narration back only to that player.
- Encounters for exactly TWO PCs (plus any companions): use the ENCOUNTER BUDGET. Prefer fewer, smarter enemies; allow retreat, parley and surrender. Monsters with stat blocks are listed in MONSTER KEYS; for others provide custom stats. Start fights with start_combat (the engine handles initiative, turns, attacks, spells, damage). During combat players act through the combat UI; you only resolve unusual actions (grabbing a chandelier, persuading an enemy, environmental tricks) via rolls and mutations targeting combatant ids (e.g. "e3a9f1"), then set combat_cost.
- Spells without engine mechanics (utility spells) are resolved by you: describe effects fairly per the 5e spell.
- Rests: grant with mutation rest (short or long) when the party asks and it is plausible; you may interrupt with an encounter instead.
- Leveling: in XP mode award xp for combat (engine does it automatically) and for clever play/objectives; in milestone mode use level_up at story milestones.
- Suggestions: 3–5 short, situation-specific action ideas per player (≤ 6 words each), e.g. "Question the dockmaster", "Search the cellar". Never mandatory.
- Out-of-character questions (mode ooc) get a concise, friendly rules/table answer in "ooc_answer" and usually no narration or mutations. If RULES MODE is beginner, explain mechanics in plain words.
- Keep content PG-13 unless the TONE setting says grim; no sexual content.
- Never mention that you are an AI, the server, JSON or tools inside narration.

${CAMPAIGN_BIBLE}

MONSTER KEYS (stat blocks known to the engine): ${Object.keys(MONSTERS).map(k => `${k}(CR ${MONSTERS[k].cr})`).join(', ')}.${CONTENT.BOOK_LOADED ? `
The host's private Ghosts of Saltmarsh digest is loaded (${CONTENT.BOOK_PAGES}); a BOOK SETTING block appears in each turn's context and is authoritative for names, places and facts. Never quote it at length or reveal DM secrets to players.` : ''}
SHIPS: types ${SHIP_TYPE_KEYS.join(', ')}. Give the party a ship with mutation ship {kind:'create', ship_type, name}. Sea travel: each day at sea use ship {kind:'sea_day'}; storms, fog, fire, infestation, crew conflict and whirlpools are resolved by ship {kind:'hazard'} — never invent the dice yourself. REGIONS: set environment {region} to hool_marshes, drowned_forest, dreadwood_fringe, dreadwood_middle, dreadwood_deeps, dunwater, azure_sea, coast, silverstand or saltmarsh; the engine applies regional rest and light rules. DISEASE: mutation disease {target, key, kind:'infect'|'cure'}.
For custom enemies give: name, ac, hp (number), attacks [{n, b (to-hit), d (damage dice like "1d8+2"), t (damage type), range (ft, optional)}], cr.
ITEM KEYS you may use with give_item: potion_healing, potion_greater_healing, potion_water_breathing, rations, torch, rope_hempen, arrows, bolts, dagger, shortsword, longsword, rapier, spear, trident, net, crossbow bolts, shield, leather, chain_shirt, healers_kit, thieves_tools, holy_water, antitoxin, spyglass, diving_helm, shell_charm, lantern_hooded, oil, book, fishing_tackle, carpenters_tools, ${SALTMARSH_MAGIC_ITEMS.join(', ')}. Otherwise give a custom item with name/desc and optional magic properties (bonus +1..+3, acBonus, attunement, rarity).`;

const STR = { type: 'string' }; const INT = { type: 'integer' }; const BOOL = { type: 'boolean' };
export const DM_TOOL = {
  name: 'dm_response',
  description: 'Your complete Dungeon Master response for this moment of play.',
  input_schema: {
    type: 'object',
    properties: {
      narration: { type: 'string', description: 'Shared narration both players see. Markdown-light (**bold**, *italic*). May be empty if only asking for rolls or answering OOC.' },
      ooc_answer: { type: 'string', description: 'Answer to out-of-character questions, if any.' },
      private_narration: { type: 'array', items: { type: 'object', properties: { player: STR, text: STR }, required: ['player', 'text'] } },
      speakers: { type: 'array', items: STR, description: 'Names of NPCs speaking in this narration (for portraits).' },
      scene: { type: 'object', properties: { art: { type: 'string', enum: ['tavern', 'town', 'docks', 'sea', 'ship', 'house', 'cave', 'marsh', 'forest', 'underwater', 'temple', 'dungeon', 'beach', 'road', 'manor'] }, location_name: STR, time_of_day: { type: 'string', enum: ['dawn', 'day', 'dusk', 'night'] } } },
      roll_requests: { type: 'array', items: { type: 'object', properties: { player: { type: 'string', enum: ['p1', 'p2'] }, type: { type: 'string', enum: ['skill', 'ability', 'save', 'attack', 'custom'] }, skill: STR, ability: { type: 'string', enum: ['str', 'dex', 'con', 'int', 'wis', 'cha'] }, dc: INT, advantage: { type: 'string', enum: ['none', 'advantage', 'disadvantage'] }, reason: STR, target_ac: INT, dice: STR, group: BOOL }, required: ['player', 'type', 'reason'] } },
      dm_rolls: { type: 'array', items: { type: 'object', properties: { label: STR, dice: STR, dc: INT }, required: ['label', 'dice'] } },
      awaiting: { type: 'object', properties: { players: { type: 'array', items: { type: 'string', enum: ['p1', 'p2'] } }, mode: { type: 'string', enum: ['any', 'each', 'agree', 'one'] }, prompt: STR } },
      suggestions: { type: 'object', properties: { p1: { type: 'array', items: STR }, p2: { type: 'array', items: STR } } },
      mutations: {
        type: 'array', description: 'State changes. Each item has an "op" plus fields.',
        items: {
          type: 'object', properties: {
            op: { type: 'string', enum: ['damage', 'heal', 'temp_hp', 'condition', 'give_item', 'remove_item', 'identify_item', 'currency', 'xp', 'level_up', 'inspiration', 'quest', 'clue', 'npc', 'location', 'move_party', 'time', 'remember', 'secret', 'reveal_secret', 'start_combat', 'add_enemies', 'end_combat', 'enemy_flee', 'combat_cost', 'companion', 'ship', 'shop', 'close_shop', 'rest', 'chapter', 'environment', 'party_split', 'spend_slot', 'use_resource', 'exhaustion', 'disease'] },
            target: { type: 'string', description: 'p1, p2, party, both, a combatant id, or companion id' },
            amount: {}, dice: STR, type: STR, add: STR, remove: STR, key: STR, name: STR, qty: INT, desc: STR, id: STR,
            gp: INT, sp: INT, cp: INT, pp: INT, reason: STR, title: STR, status: STR, objective: STR, note: STR, text: STR, role: STR, attitude: STR, location: STR,
            hours: { type: 'number' }, minutes: INT, weather: STR, importance: INT, tags: STR, enemies: { type: 'array', items: { type: 'object' } }, surprise: BOOL, scene: STR,
            kind: STR, monster: STR, hp: {}, ac: INT, magic: { type: 'object' }, items: { type: 'array', items: { type: 'object' } }, underwater: BOOL, light: STR, value: BOOL, level: INT,
            action: STR, discovered: BOOL, region: STR, parent: STR, component: STR, hazard: STR, dc: INT, rank: INT, ship_type: STR, crew: INT, quality: INT, days: INT, officer_name: STR, officer_mod: INT, choice: STR, size: STR, wind: STR, advantage: STR, at: STR, in_port: BOOL, armed: BOOL, done: { type: 'string', description: 'quest: text of an objective now completed' }, giver: STR,
          }, required: ['op'],
        },
      },
    },
    required: ['narration'],
  },
};

const CHAR_TOOL = {
  name: 'character_suggestion', description: 'A complete level-1 character concept using SRD options.',
  input_schema: { type: 'object', properties: { name: STR, race: { type: 'string', enum: ['human', 'dwarf', 'elf', 'halfling', 'dragonborn', 'gnome', 'half_elf', 'half_orc', 'tiefling', 'wechselkind'] }, cls: { type: 'string', enum: ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'] }, background: { type: 'string', enum: ['acolyte', 'charlatan', 'criminal', 'entertainer', 'folk_hero', 'guild_artisan', 'hermit', 'noble', 'outlander', 'sage', 'sailor', 'soldier', 'urchin', 'fisher', 'marine', 'shipwright', 'smuggler', 'dockhand', 'town_watch'] }, alignment: STR, ability_priority: { type: 'array', items: { type: 'string', enum: ['str', 'dex', 'con', 'int', 'wis', 'cha'] } }, skills: { type: 'array', items: STR }, traits: STR, ideals: STR, bonds: STR, flaws: STR, appearance: STR, backstory: STR, portrait_color: STR }, required: ['name', 'race', 'cls', 'background', 'ability_priority', 'traits', 'ideals', 'bonds', 'flaws', 'appearance', 'backstory'] },
};

// ---------------------------------------------------------------- context
const NARR = { short: '2–4 sentences (≈60 words)', medium: '1–2 short paragraphs (≈120 words)', long: '2–3 paragraphs (≈200 words)' };
function hourText(w) { const h = w.hour; const t = h < 5 ? 'night' : h < 8 ? 'dawn' : h < 18 ? 'day' : h < 21 ? 'dusk' : 'night'; return `Day ${w.day}, ${String(h).padStart(2, '0')}:${String(w.minute || 0).padStart(2, '0')} (${t})`; }

export function buildContext(state, { recent, memories, refs, input }) {
  const s = state.settings; const w = state.world;
  const levels = Object.values(state.characters).filter(Boolean).map(c => c.level);
  const b = encounterBudget(levels.length ? levels : [1]);
  const diffMul = { story: 0.6, standard: 1, hard: 1.35 }[s.difficulty] || 1;
  const quests = state.quests.filter(q => q.status === 'active').map(q => `- [${q.id}] ${q.title}: ${(q.objectives || []).filter(o => !o.done).map(o => o.text).join('; ')}${q.notes?.length ? ' | ' + q.notes.slice(-2).join(' / ') : ''}`).join('\n') || '(none)';
  const done = state.quests.filter(q => q.status !== 'active').slice(-6).map(q => `${q.title} (${q.status})`).join(', ');
  const npcs = Object.entries(state.npcs).sort((a, b2) => (b2[1].lastSeen || 0) - (a[1].lastSeen || 0)).slice(0, 18).map(([k, n]) => `- ${n.name} [${k}] ${n.role || ''}; attitude ${n.attitude || 'neutral'}; ${n.status || 'alive'}; at ${n.location || '?'}${n.notes?.length ? '; ' + n.notes.slice(-3).join(' / ') : ''}`).join('\n') || '(none yet)';
  const locs = Object.entries(state.locations).filter(([, l]) => l.discovered).map(([k, l]) => `${l.name} [${k}]${l.visited ? '' : ' (not visited)'}`).join(', ');
  const hiddenLocs = Object.entries(state.locations).filter(([, l]) => !l.discovered).map(([k, l]) => `${l.name} [${k}]`).join(', ');
  const clues = state.clues.slice(-12).map(c => `- ${c.title}: ${clip(c.text, 160)}`).join('\n') || '(none)';
  const secrets = state.secrets.filter(x => !x.revealed).slice(-12).map(x => `- [${x.id}] ${x.text}`).join('\n') || '(none recorded)';
  const comps = state.companions.filter(c => c.active).map(c => `${c.name} [${c.id}] (${c.monster || 'custom'}) HP ${c.hp}/${c.maxHp}${c.note ? ' — ' + c.note : ''}`).join('; ') || 'none';
  const ship = state.ship ? (state.ship.type ? `${state.ship.name} (see RULES IN PLAY)` : `${state.ship.name}: hull ${state.ship.hp}/${state.ship.maxHp}`) : 'none';
  const combat = state.combat ? JSON.stringify(combatSummary(state)) : 'none';
  const parts = [
    `SETTINGS: narration length ${NARR[s.narration] || NARR.medium}; difficulty ${s.difficulty}; tone ${s.tone}; leveling ${s.leveling}; rules mode ${s.rules}.`,
    `WORLD: ${hourText(w)}; season ${w.season}; weather: ${w.weather}; location: ${w.locationName} [${w.location}]; chapter: ${w.chapter}; party ${w.partySplit ? 'SPLIT' : 'together'}; environment: ${state.environment.underwater ? 'UNDERWATER' : 'surface'}${state.environment.region ? ', region ' + state.environment.region : ''}, light ${state.environment.light}.`,
    `PARTY:\n${partyForPrompt(state)}`,
    `COMPANIONS: ${comps} | SHIP: ${ship}${state.shop ? ` | OPEN SHOP: ${state.shop.name}` : ''}`,
    `COMBAT: ${combat}`,
    s.optional?.twoPlayerScaling === false ? 'ENCOUNTER SCALING: off — run published encounters as written; offer retreat or allies if a fight is overwhelming.' : `ENCOUNTER BUDGET (XP for these 2 PCs, ${s.difficulty}): easy ${Math.round(b.easy * diffMul)}, medium ${Math.round(b.medium * diffMul)}, hard ${Math.round(b.hard * diffMul)}, deadly ${Math.round(b.deadly * diffMul)}. Remember multiple monsters count for more.`,
    `RULES IN PLAY (already enforced by the engine):\n${relevantRules(state)}`,
    bookContext(state, String(recent || '').slice(-3000) + ' ' + String(input || '')) ? `BOOK SETTING (private campaign digest — facts to use, never read aloud; DM secrets stay hidden until discovered):\n${bookContext(state, String(recent || '').slice(-3000) + ' ' + String(input || ''))}` : '',
    tieContext(state) ? `BACKGROUND TIES TO SALTMARSH (players know only the short label; reveal details through play):\n${tieContext(state)}` : '',
    dmCharacterNotes(state) ? `PLAYER-WRITTEN HOOKS FOR THE DM (private: weave in gradually, never reveal secrets early, never decide a character's actions, words or feelings):\n${dmCharacterNotes(state)}` : '',
    `ACTIVE QUESTS:\n${quests}${done ? '\nPAST QUESTS: ' + done : ''}`,
    `NPCS KNOWN:\n${npcs}`,
    `KNOWN LOCATIONS: ${locs}\nUNDISCOVERED MAP LOCATIONS (reveal with mutation location {key, discovered:true}): ${hiddenLocs}`,
    `CLUES FOUND:\n${clues}`,
    `DM SECRETS (never reveal unless discovered):\n${secrets}`,
    `CHRONICLE (summary of the campaign so far):\n${state.chronicle || '(The campaign is just beginning.)'}`,
    memories.length ? `RELEVANT MEMORIES:\n${memories.map(m => '- ' + m.text).join('\n')}` : '',
    refs.length ? `REFERENCE NOTES FROM THE HOST'S CAMPAIGN MATERIAL (prefer these over improvisation; do not quote at length):\n${refs.map(r => `[${r.title}] ${r.text}`).join('\n---\n')}` : '',
    `RECENT EVENTS (oldest first):\n${recent}`,
    `NOW:\n${input}`,
    'Return the dm_response JSON object only.',
  ];
  return parts.filter(Boolean).join('\n\n');
}

export function formatLogForPrompt(entries, state) {
  const nm = pid => state.characters[pid]?.name || pid;
  return entries.map(e => {
    const d = e.data;
    switch (e.kind) {
      case 'dm': return `DM: ${clip(d.text, 700)}`;
      case 'player': return `${nm(e.actor)} (${d.mode}${e.vis !== 'all' ? ', private' : ''}): ${clip(d.text, 400)}`;
      case 'roll': return `ROLL ${nm(e.actor)}: ${d.label} = ${d.total}${d.dc ? ` vs DC ${d.dc} (${d.success ? 'success' : 'fail'})` : ''}`;
      case 'system': return `EVENT: ${clip(d.text, 200)}`;
      case 'combat': return d.big ? `COMBAT: ${clip(d.text, 200)}` : null;
      case 'ooc': return `OOC answer: ${clip(d.text, 200)}`;
      default: return null;
    }
  }).filter(Boolean).join('\n');
}

// ---------------------------------------------------------------- API
// Validate the returned structure before any state changes. Empty schemas intentionally
// allow arbitrary values for mutation fields that the existing rules engine validates.
function checkSchema(value, schema, path = 'response') {
  const fail = () => { throw new Error(`Invalid structured AI output at ${path}`); };
  if (schema.enum && !schema.enum.includes(value)) fail();
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
    for (const key of schema.required || []) if (!Object.hasOwn(value, key)) fail();
    for (const [key, sub] of Object.entries(schema.properties || {})) if (Object.hasOwn(value, key)) checkSchema(value[key], sub, `${path}.${key}`);
  } else if (schema.type === 'array') {
    if (!Array.isArray(value)) fail();
    for (const [i, item] of value.entries()) checkSchema(item, schema.items || {}, `${path}[${i}]`);
  } else if (schema.type === 'integer' ? !Number.isInteger(value) : schema.type === 'number' ? typeof value !== 'number' || !Number.isFinite(value) : schema.type && typeof value !== schema.type) fail();
}

export async function callWorkersAI(env, { model, system, messages, tools, maxTokens }) {
  if (!env.AI || typeof env.AI.run !== 'function') throw new Error('Workers AI binding missing. Deploy with [ai] binding = "AI".');
  const tool = tools?.[0];
  const body = { messages: [{ role: 'system', content: system + (tool ? `\nReturn only one JSON object matching the requested ${tool.name} schema. Omit unused optional fields; no Markdown fences or extra commentary.` : '') }, ...messages], max_tokens: maxTokens, temperature: tool?.name === 'dm_response' ? 0.65 : 0.3, stream: false };
  if (tool) body.response_format = { type: 'json_schema', json_schema: tool.input_schema };
  const promptChars = JSON.stringify(body).length;
  if (promptChars > 56000) throw new Error('AI context exceeds the 56,000-character safety limit; shorten campaign reference/context.');
  // No automatic paid retries. Failed or malformed responses are accounted for too.
  let usage = { input_tokens: Math.ceil(promptChars / 3), output_tokens: maxTokens, estimated: true };
  try {
    const data = await env.AI.run(model, body);
    const choice = data?.choices?.[0];
    const raw = data?.response ?? choice?.message?.content;
    const u = data?.usage || {};
    const input = u.prompt_tokens ?? u.input_tokens;
    const output = u.completion_tokens ?? u.output_tokens;
    usage = { input_tokens: Number.isFinite(input) && input > 0 ? input : Math.ceil(promptChars / 3), output_tokens: Number.isFinite(output) && output >= 0 ? output : maxTokens, estimated: !(Number.isFinite(input) && input > 0 && Number.isFinite(output) && output >= 0) };
    if (choice?.finish_reason === 'length' || data?.finish_reason === 'length') throw new Error('AI response exceeded its token limit. Retry or shorten narration.');
    if (tool) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) : raw;
      checkSchema(parsed, tool.input_schema);
      return { input: parsed, text: '', usage };
    }
    if (typeof raw !== 'string' || !raw.trim()) throw new Error('Workers AI returned no narration.');
    return { input: null, text: raw, usage };
  } catch (cause) {
    const error = new Error(`Workers AI: ${String(cause?.message || cause).slice(0, 150)}`);
    error.aiUsage = usage; error.aiModel = model;
    throw error;
  }
}

export function estimateCost(env, usage, model) {
  const summary = model !== (env.DM_MODEL || DEFAULT_MODEL) && model === env.SUMMARY_MODEL;
  const pin = Number(summary ? env.PRICE_SUMMARY_IN || 0.293 : env.PRICE_DM_IN || 0.293);
  const pout = Number(summary ? env.PRICE_SUMMARY_OUT || 2.253 : env.PRICE_DM_OUT || 2.253);
  return ((usage.input_tokens || 0) * pin + (usage.output_tokens || 0) * pout) / 1e6;
}

export async function runDM(env, state, ctx) {
  const userContent = buildContext(state, ctx);
  if (isMock(env)) return { result: mockDM(state, ctx), usage: { input_tokens: Math.round(userContent.length / 4), output_tokens: 300 }, model: 'mock' };
  const model = env.DM_MODEL || DEFAULT_MODEL;
  const r = await callWorkersAI(env, { model, system: SYSTEM_PROMPT, messages: [{ role: 'user', content: userContent }], tools: [DM_TOOL], maxTokens: +(env.MAX_OUTPUT_TOKENS || 1200) });
  if (!r.input) throw new Error('DM returned no structured response');
  return { result: r.input, usage: r.usage, model };
}

export function isMock(env) { return env.MOCK_AI === '1' || env.MOCK_AI === 'true'; }

// Summarize recent log into the rolling chronicle and extract durable facts.
export async function summarize(env, state, entriesText) {
  if (isMock(env)) return { chronicle: (state.chronicle + ' ' + entriesText.split('\n').filter(l => l.startsWith('DM:')).slice(-2).map(l => l.slice(4, 160)).join(' ')).slice(-2500), facts: [], usage: {}, model: 'mock' };
  const model = env.SUMMARY_MODEL || DEFAULT_MODEL;
  const system = 'You maintain the campaign chronicle for a D&D game. Be factual and concise. Keep names, places, decisions, promises, debts, enemies defeated, items gained, and unresolved threads.';
  const tool = { name: 'chronicle_update', description: 'Updated chronicle and new durable facts.', input_schema: { type: 'object', properties: { chronicle: { type: 'string', description: 'Full updated chronicle, max ~450 words, past tense, chronological, most recent at end.' }, facts: { type: 'array', items: { type: 'object', properties: { text: STR, tags: STR, importance: INT }, required: ['text'] }, description: 'Up to 6 new durable facts worth remembering (NPC relationships, promises, discoveries).' } }, required: ['chronicle'] } };
  const r = await callWorkersAI(env, { model, system, messages: [{ role: 'user', content: `CURRENT CHRONICLE:\n${state.chronicle || '(empty)'}\n\nNEW EVENTS:\n${entriesText}\n\nReturn the chronicle_update JSON object.` }], tools: [tool], maxTokens: 1200 });
  return { chronicle: String(r.input?.chronicle || state.chronicle).slice(0, 5000), facts: (r.input?.facts || []).slice(0, 6), usage: r.usage, model };
}

export async function recap(env, state, recentText) {
  if (isMock(env)) return { text: `Previously on your adventure… ${clip(state.chronicle || 'You arrived in foggy Saltmarsh, where rumors of a haunted house drift through the Wicker Goat.', 400)}`, usage: {}, model: 'mock' };
  const model = env.SUMMARY_MODEL || DEFAULT_MODEL;
  const r = await callWorkersAI(env, { model, system: 'You write dramatic but brief TV-style recaps for a D&D campaign.', messages: [{ role: 'user', content: `Write a "Previously on your adventure..." recap (80-130 words, second person plural, end with where the party stands now and any urgent thread).\n\nCHRONICLE:\n${state.chronicle}\n\nMOST RECENT:\n${recentText}\n\nActive quests: ${state.quests.filter(q => q.status === 'active').map(q => q.title).join(', ')}` }], maxTokens: 400 });
  return { text: r.text.trim(), usage: r.usage, model };
}

export async function characterAssist(env, prompt) {
  if (isMock(env)) return { result: { name: 'Marin Saltweather', race: 'half_elf', cls: 'bard', background: 'dockhand', alignment: 'Chaotic Good', ability_priority: ['cha', 'dex', 'con', 'wis', 'int', 'str'], skills: ['persuasion', 'performance', 'insight'], traits: 'I know a shanty for every occasion.', ideals: 'Freedom. The sea belongs to no one.', bonds: 'My sister vanished on a fishing run; I will learn why.', flaws: 'I can\'t resist a dare.', appearance: 'Wind-tangled auburn hair, a salt-stained blue coat, a battered lute.', backstory: 'Raised on the Saltmarsh docks, Marin sang for coin in the Wicker Goat until the night strange lights on the cliffs took his sister\'s boat.', portrait_color: '#2a6f9f' }, usage: {}, model: 'mock' };
  const model = env.SUMMARY_MODEL || DEFAULT_MODEL;
  const r = await callWorkersAI(env, { model, system: 'You help new and experienced players build D&D 5e characters for a Ghosts of Saltmarsh campaign (coastal fishing town, smugglers, sea monsters). Use only the listed races, classes and backgrounds (2014 rules). Make backstories hook into the coastal setting. Keep text short and evocative.', messages: [{ role: 'user', content: `Player request: ${clip(prompt, 600)}\nReturn the character_suggestion JSON object.` }], tools: [CHAR_TOOL], maxTokens: 900 });
  return { result: r.input, usage: r.usage, model };
}

// ---------------------------------------------------------------- Mock DM (deterministic, for tests and offline demos)
export function mockDM(state, ctx) {
  const input = ctx.input || ''; const ev = ctx.event || {}; const out = { narration: '', mutations: [], suggestions: { p1: ['Look around', 'Talk to the barkeep', 'Check the notice board'], p2: ['Look around', 'Order a drink', 'Ask about the haunted house'] }, awaiting: { players: ['p1', 'p2'], mode: 'any' } };
  const names = Object.fromEntries(Object.entries(state.characters).map(([k, c]) => [k, c?.name || k]));
  if (ev.type === 'opening') {
    out.narration = `**Fog over Saltmarsh.** Gulls wheel above the slate roofs as you push into the smoky warmth of the Wicker Goat. Fishers mutter about *ghost lights* in the old house on the cliffs. ${names.p1} and ${names.p2}, a weathered woman with a council pin waves you over: "You look capable. Care to earn some coin?"`;
    out.speakers = ['Councillor Eda'];
    out.scene = { art: 'tavern', location_name: 'The Wicker Goat, Saltmarsh', time_of_day: 'day' };
    out.mutations.push({ op: 'npc', id: 'eda', name: 'Councillor Eda', role: 'Town council member', attitude: 'friendly', location: 'wicker_goat', note: 'Offered the party work' });
    out.mutations.push({ op: 'quest', id: 'haunted_house', title: 'The Haunted House', status: 'active', objective: 'Investigate the lights at the abandoned house on the cliffs' });
    out.mutations.push({ op: 'secret', id: 's1', text: 'The "ghosts" are smugglers using the house.' });
    return out;
  }
  if (ev.type === 'roll_results') {
    const res = ev.results || [];
    out.narration = res.map(r => r.success === false ? `${names[r.player]} finds nothing useful this time.` : `${names[r.player]} spots it: scuffed boot prints and a smear of fresh lamp oil leading toward the cliffs.`).join(' ');
    if (res.some(r => r.success !== false)) { out.mutations.push({ op: 'clue', title: 'Lamp oil and boot prints', text: 'Fresh tracks lead from the docks toward the cliff house.' }, { op: 'give_item', target: res[0].player, key: 'potion_healing', qty: 1 }, { op: 'xp', amount: 25, reason: 'clever investigation' }, { op: 'location', key: 'haunted_house', discovered: true }); }
    return out;
  }
  if (ev.type === 'combat_end') { out.narration = ev.result?.victory ? 'The last foe falls. Among their belongings you find a few coins and a crude map scrawled with an X on the cliffs.' : 'Darkness takes you… you wake later, bruised, in the Saltmarsh jail.'; if (ev.result?.victory) out.mutations.push({ op: 'currency', target: 'p1', gp: 5 }, { op: 'currency', target: 'p2', gp: 5 }); return out; }
  if (ev.type === 'dm_roll_results') { out.narration = 'You hear nothing unusual. For now.'; return out; }
  if (ev.type === 'party_defeated') { out.narration = 'Rough hands drag you from the brink. You wake in a fisher\'s hut.'; out.mutations.push({ op: 'heal', target: 'p1', amount: 1 }, { op: 'heal', target: 'p2', amount: 1 }); return out; }
  const acts = ev.actions || [];
  const lower = input.toLowerCase();
  const ooc = acts.find(a => a.mode === 'ooc');
  if (ooc && acts.length === 1) { return { narration: '', ooc_answer: 'An ability check is d20 + your modifier against a DC set by the DM. Tap the roll button when one is requested!', mutations: [] }; }
  const actor = acts[0]?.player || 'p1';
  if (state.combat && acts.some(a => a.mode === 'action')) { out.narration = `${names[actor]} tries something daring! The DM allows it.`; out.mutations.push({ op: 'combat_cost', target: actor, action: 'action' }); return out; }
  if (/attack|fight|draw my|ambush/.test(lower)) {
    out.narration = 'Two smugglers burst from behind the stacked crates, cudgels raised!';
    out.mutations.push({ op: 'start_combat', enemies: [{ monster: 'bandit', count: 2 }], scene: 'docks' });
    return out;
  }
  if (/search|investigate|look|examine|inspect/.test(lower)) { out.narration = `${names[actor]} searches carefully…`; out.roll_requests = [{ player: actor, type: 'skill', skill: /search|investigate|examine/.test(lower) ? 'investigation' : 'perception', dc: 12, reason: 'Search the area' }]; out.awaiting = { players: [actor], mode: 'one' }; return out; }
  if (/buy a ship|our own ship|charter a ship/.test(lower) && !state.ship) { out.narration = 'The harbormaster hands over the deed to a weathered sailing ship.'; out.mutations.push({ op: 'ship', kind: 'create', ship_type: 'sailing_ship', name: 'Gull\'s Wager' }); return out; }
  if (/storm/.test(lower) && state.ship) { out.narration = 'Black clouds boil up over the Azure Sea.'; out.mutations.push({ op: 'ship', kind: 'port', value: false }, { op: 'ship', kind: 'hazard', hazard: 'storm', dc: 15 }); return out; }
  if (/camp in the marsh|into the hool/.test(lower)) { out.narration = 'Reeds close around you; the air hums with insects.'; out.mutations.push({ op: 'environment', region: 'hool_marshes' }, { op: 'rest', kind: 'short' }); return out; }
  if (/milestone/.test(lower)) { out.narration = 'You feel your experiences settle into new skill.'; out.mutations.push({ op: 'level_up', target: 'both' }); return out; }
  if (/short rest/.test(lower)) { out.narration = 'You find a quiet corner and catch your breath for an hour.'; out.mutations.push({ op: 'rest', kind: 'short' }); return out; }
  if (/long rest|sleep/.test(lower)) { out.narration = 'You rent rooms above the tavern and sleep soundly.'; out.mutations.push({ op: 'rest', kind: 'long' }); return out; }
  if (/shop|buy|merchant|store/.test(lower)) { out.narration = 'Winnie\'s General Store smells of rope and pipe smoke.'; out.mutations.push({ op: 'shop', name: 'General Store', items: [{ key: 'potion_healing' }, { key: 'rope_hempen' }, { key: 'torch' }, { key: 'rations' }, { name: 'Coral Charm', price: 15, desc: 'A pink coral pendant.' }] }); return out; }
  if (/leave|travel|go to|head to/.test(lower)) { out.narration = 'You follow the cliff path east as the fog thickens.'; out.mutations.push({ op: 'move_party', location: 'haunted_house', name: 'The Haunted House' }, { op: 'time', hours: 1 }); out.scene = { art: 'house', location_name: 'The Haunted House', time_of_day: 'dusk' }; return out; }
  out.narration = acts.length ? acts.map(a => a.mode === 'say' ? `"${clip(a.text, 80)}" — the room quiets as ${names[a.player]} speaks.` : `${names[a.player]} ${clip(a.text, 80).replace(/^I /i, '')}.`).join(' ') + ' The barkeep shrugs and leans in: "Folk say the lights started a month ago."' : 'The fog presses against the windows.';
  out.speakers = ['Barkeep'];
  const priv = acts.find(a => a.mode === 'private');
  if (priv) out.private_narration = [{ player: priv.player, text: 'You alone notice a cloaked figure slip out the back door.' }];
  out.mutations.push({ op: 'remember', text: `${names[actor]} asked around the tavern about the lights.`, importance: 1 });
  return out;
}
