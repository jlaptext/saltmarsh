# Architecture

## Components
- **Frontend (GitHub Pages)**: vanilla ES modules with no build step. It's a PWA with a service worker that caches the app shell (API calls are never cached). `js/rules/*` is shared with the Worker, so the client can preview numbers, but the server is always authoritative.
- **Worker (`worker/src/index.js`)**: the public HTTP API: `POST /api/create`, `POST /api/join`, `GET /api/campaign/:id/ws` (WebSocket upgrade), `GET /api/campaign/:id/export`, `POST /api/campaign/:id/delete`, `GET /api/health`. It handles CORS / origin checks, per-IP rate limits, and the optional `ACCESS_CODE`.
- **Directory Durable Object**: maps room codes to campaign ids (codes use 24 letters, excluding I and O, with a profanity filter), enforces the daily campaign-creation cap, and tracks global AI calls and spend.
- **CampaignRoom Durable Object (one per campaign)**: holds the authoritative state in its own SQLite database. It's the WebSocket hub (hibernation API, so idle campaigns cost nothing), runs the rules engine, and orchestrates the AI DM.

## Security
- Campaign ids are 256-bit Durable Object ids. Player tokens are 256-bit random values stored only as SHA-256 hashes and compared in constant time. The room code is only for joining an **empty** seat.
- Workers AI runs through the native server binding; no third-party AI credential is needed. ACCESS_CODE remains a Cloudflare secret.
- Player views are filtered server-side: no DM secrets, no undiscovered locations, no exact enemy HP, no partner private messages, and no hidden item identities.
- Player-written private DM notes and advancement plans are removed from the partner's view and from non-host backups. They're only added to the AI prompt (`PLAYER-WRITTEN HOOKS FOR THE DM`).
- Sourcebook and optional-rule toggles are host-only and enforced server-side in `validateCharacter` and `applyLevelUp`. Clients can't send engine-internal combat parameters.
- Duplicate protection: every client message carries a `cid`. The server ignores repeats, which makes the client's resend-after-reconnect safe.
- Rate limits: 90 messages/min per player, 12 DM actions/min, plus daily AI call and budget caps per campaign and globally.

## Data model (SQLite in each CampaignRoom)
See `worker/migrations/0001_campaign_schema.sql`. Migrations are applied automatically.
- `kv('state')`: the authoritative JSON state: players (token hashes), characters, world (day/hour/weather/location/chapter), environment (underwater/light), locations (discovered flags), quests (objectives/notes), clues, NPCs (role/attitude/status/location/notes), secrets, companions, ship, party stash and funds, shop, combat (grid, combatants, initiative, turn economy), pending rolls and actions, awaiting, suggestions, chronicle, settings, personal notes.
- `log`: every narration, action, roll and event, with visibility (`all` or one player).
- `memories`: durable facts (from the DM's `remember` op and summarizer extraction), retrieved by keyword relevance.
- `reference`: host-supplied campaign notes, chunked (~1.4k chars) with keyword indexes.
- `usage`: tokens and estimated cost per UTC day.

## AI DM pipeline (`campaign-room.js`, `dm.js`)
1. **Inputs are queued**: player actions (with a short debounce so simultaneous actions are processed together), roll results, combat endings, recaps. One DM call runs at a time, which gives an authoritative order.
2. **Context is assembled** every turn: system prompt (rules of engagement + original campaign outline + monster list; no cache discount assumed), then settings, world, compact party sheets, companions/ship, combat summary, encounter XP budget for 2 PCs, active quests, known NPCs, discovered and undiscovered locations, clues, DM secrets, the rolling chronicle, the top memories, the top reference-note excerpts, the last ~14 public log entries plus relevant private entries, and the new input.
3. **Structured output**: Workers AI returns a `dm_response` JSON object via JSON Schema mode; the adapter validates its structure. It returns narration, OOC answer, private narration, speakers, scene art, roll requests, hidden DM rolls, awaiting, suggestions and **mutations**.
4. **Validation** (`mutations.js`): each mutation op is checked and clamped. For example, it blocks duplicate unique items, reviving dead NPCs without a reason, bad dice expressions, unknown monsters and negative money. Then it's applied to state and logged.
5. **Rolls**: requested rolls become buttons. The server computes modifiers (skills, saves, auras, racial advantages, conditions, exhaustion, inspiration, bardic dice) and rolls with `crypto.getRandomValues`. The results go back to the DM for narration. Hidden DM rolls are resolved immediately and sent in a follow-up call.
6. **Memory upkeep**: every ~48 new log entries, the configured summary model folds them into the chronicle (≤ ~450 words) and extracts durable facts. After 6+ hours away, a "Previously on…" recap is generated on reconnect.
7. **Failures**: no automatic paid retries; on a failed call, the queued inputs are restored and players see a Retry button. Nothing is lost.

## Rules modules (v1.2)
- `rules/sources.js`: the sourcebook registry (`src` tags: srd, phb, dmg, mm, tcoe, gos, ghpg, xge, house), optional rules, and `allowed(entry, settings)` / `optionOn(key, settings)`.
- `rules/expansions.js`: registers Wechselkind, Urchin, Battle Master, maneuvers, Tasha's styles and feats into the shared tables at import time. Races carry a `mech` block (creature type, size, noBreathe/noEat/noDrink/noSleep, immunities, save advantages, moveThroughLarger) that combat, saves, rests, breath and the mutation guard read. Nothing is special-cased by race name.
- `worker/src/rules-context.js`: builds a compact `RULES IN PLAY` block (only the party's actual traits, maneuvers, feats and styles, plus underwater and ship notes when relevant). Unverified details are flagged for DM adjudication.
- Level-ups run on a `structuredClone` and commit only if every choice validates. That makes level-ups atomic, and a second level-up message can't double-spend.
- State version 3. `migrateState` runs on load and on backup restore.

## Book content and the sea (v1.3)
- `rules/saltmarsh.js` (shared): PHB and Ghosts of Saltmarsh backgrounds with tool/gear choices and spoiler-free tie labels, appendix B items, `validateBackgroundChoices`, `backgroundEquipment`.
- `rules/ships.js` (shared, deterministic): ship stat blocks and components, thresholds, speed/pace, crew quality, officer checks, `groupCheck`, `resolveHazard`, repairs, morale, mutiny, shore leave, the shipwright patch, upgrades, weapon attacks and crashes.
- `worker/src/sea.js`: the DM `ship` op, player ship actions, region rules (rest checks, spores, dreams, light), bluerot upkeep.
- `worker/src/content/`: `index.js` imports `book.js` (private, git-ignored). That file registers appendix C monsters into the engine and exports the tagged DM digest, tie details and region definitions. `book.stub.js` replaces it when it's absent (`ensure-book.mjs` runs before tests, dev and deploys).
  - `rules-context.js#bookContext` picks the always-on sections plus tag matches (about a 9k-character budget).
  - Nothing from it is ever placed in campaign state, so player views and backups cannot carry it.

## Combat engine (`frontend/js/rules/combat.js`)
Deterministic and server-side, using a 5-ft-square grid where diagonals cost 5 ft. It implements initiative, turn economy, Dijkstra movement with difficult terrain and blocking enemies, opportunity attacks (both ways), cover from obstacles and creatures (Bresenham line), advantage/disadvantage from conditions, prone, invisible/hidden, dodge, help, pack tactics, blood frenzy, long range, adjacent enemies and underwater rules, crits (champion ranges, auto-crit on paralyzed/unconscious targets), damage types with resistance/immunity/vulnerability, undead fortitude, concentration saves, death saves, and NPC tactics (target selection, movement, multiattack, ranged vs. melee, flee when turned). It also handles spell mechanics for attack, save, auto-hit, heal, temp HP, buffs, marks, HP-pool and teleport spells. Spells without mechanics are handed to the DM.

## WebSocket protocol (client → server `t`)
`chat, draft, roll_abilities, ai_assist, save_character, ready, start, act{mode,text}, proceed, roll{id}, free_roll, init_roll, combat{action}, inv{op}, shop{op}, gold, prepare, cast, feature, hit_die, levelup, inspiration_toggle, note, settings, ref_add, ref_list, ref_del, recap, free_seat, history, ping`.
Server → client: `hello{state,log}`, `update{state,log}`, `ack{cid}`, `error`, `history`, `assist`, `refs`, `deleted`.
