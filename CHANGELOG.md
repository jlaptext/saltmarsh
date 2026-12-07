# v1.3.0 — Ghosts of Saltmarsh book content (2026-12-07)

Built from the chapter 1 and appendix A–C pages you supplied. Everything is written as game numbers and short summaries in this project's own words; no book text is copied. Upgrading from v1.2: redeploy the Worker and the frontend. Old campaigns migrate automatically (state v2 → v3). See [docs/UPGRADE-1.3.md](docs/UPGRADE-1.3.md).

**Character creator: every 2014 background**
- All Player's Handbook backgrounds: Acolyte, Charlatan, Criminal, Entertainer, Folk Hero, Guild Artisan, Hermit, Noble, Outlander, Sage, Sailor, Soldier and Urchin, with their skills, tools, languages, gear and features.
  - Tool choices are offered and enforced: a gaming set, an instrument, or a type of artisan's tools. The chosen tool also becomes the item's name.
- The four Ghosts of Saltmarsh backgrounds: **Fisher** (Harvest the Water), **Marine** (Steady), **Shipwright** (I'll Patch It!, which works on the party's ship) and **Smuggler** (Down Low). Each has its gear choices and a free-text field for its personal story (fishing tale, hardship endured, life at sea, claim to fame).
- **Saltmarsh ties**: every background that has a tie in chapter 1 offers a short, spoiler-free choice in the builder.
  - Examples: a follower of Procan or a missionary; your regular tavern; your folk-hero deed; your hermit's secret; your noble's reason for coming; which council member an urchin knows something about.
  - The DM-only details behind each choice stay on the server and reach only the AI DM.
- The old house Fisher and Smuggler are now "Coastal Fisher (house)" and "Cove Runner (house)". Existing characters keep their sheets.

**Ships and the sea (appendix A)**
- Six ship stat blocks: rowboat, keelboat, longship, sailing ship, galley, warship. Each has hull, helm, oars, sails, weapons and ram components with their AC, hit points, damage thresholds, speed lost to damage, wind speeds, and actions per turn by crew size.
- Crew quality (−10 to +10) and the six officer roles. Players assign officers, PCs or NPCs, from the Party tab.
- The server rolls every hazard as a group check: crew conflict, fire, fog, infestation, storm and whirlpool. Each assigned officer rolls with their real modifier; a missing officer counts as a failure; the crew rolls d20 + quality. The four result bands are applied automatically: component damage, quality changes, sailors lost, speed halved, drifting off course, mutiny.
- Daily sea rolls, bosun repairs, first-mate morale, daily mutiny checks, shore leave, the Shipwright's patch, full repairs ashore, ship weapon attacks, crashes, and all 22 superior upgrades. Upgrades with numeric effects are applied by the engine: reinforced hull, living vessel, dragon sails, frost-locked hull, arcane artillery, explosive rounds.
- The Party tab shows a ship panel with component bars, crew, speed, travel pace, officers and the actions available to you.

**Monsters, items and regions**
- Appendix C creatures (~57) as engine stat blocks: sahuagin of every rank, drowned ones, koalinth, locathah, lizardfolk, bullywugs, pirates, deep scions, skum, juvenile kraken, Maw of Sekolah, Thousand Teeth and more. Their special abilities are summarized for the DM.
  - New engine support: martial advantage, half damage on a successful save, and diseases carried by attacks.
- **Bluerot** disease: lowers CON and CHA, grants water breathing, causes radiant vulnerability, and has daily saves on long rests that can cure it or burst the boils. Wechselkind and other disease-immune characters are unaffected.
- Appendix B items: Charm of Plant Command, Cursed Luckstone, Helm of Underwater Action (swim 30 ft, darkvision 60 ft and water breathing while attuned), Pipe of Remembrance, Pressure Capsule, Sekolahian Worshiping Statuette.
- Region rules applied by the server:
  - Hool Marshes: a Survival DC 15 check before any rest, or the rest gives no benefit.
  - Drowned Forest: Hit Dice heal only half, and maximum HP drops each long rest.
  - Dreadwood: light zones, and dark dreams on long rests.

**AI DM**
- A private **book digest** covering factions, the council and their secrets, the Scarlet Brotherhood plot, the town's places, downtime, law, the region and its encounter lists, pirate ships, wrecks, sea environs, the underwater sites, faction hooks and bluerot. Every turn the DM gets the always-on sections plus whichever sections match where the party is (about 27k characters total, well under the 56k limit).
- The corrected public outline now has Eda as senior councillor, Seaton to the east, the Wicker Goat as the guards' and miners' tavern, and new map places.

**Privacy: book content stays off GitHub**
- `worker/src/content/book.js` holds everything derived from the book. It is git-ignored: it ships to your Cloudflare Worker but never to the public repo or the players' web app.
- If the file is missing (for example in a fresh clone), a stub is copied in automatically and the game runs with SRD content only.

**Tests**
- 16 new rule tests (`rules.v13.test.mjs`): backgrounds, ties, ships, hazards, upgrades, bluerot, regions, items, privacy and migration.
- 15 new end-to-end checks (`e2e.v13.mjs`).
- A new browser test (`ui_v13.py`).
- All earlier suites pass: 16 + 22 rule tests, 44 + 19 end-to-end checks, and both earlier browser tests.

# v1.2.0 — Rules & character expansion (2026-12-07)

Upgrade from v1.1: no new Durable Object classes and no Wrangler migration. Redeploy the Worker, publish the frontend, and old campaigns upgrade automatically on first load (state v1 → v2). See [docs/UPGRADE-1.2.md](docs/UPGRADE-1.2.md).

**New playable options**
- **Wechselkind** race (Grim Hollow Player's Guide 2021). Size Small, speed 25 ft, Acrobatics, poison resistance and Faerie Glamour (Disguise Self once per long rest, restricted to its glamour form). Its unusual traits are real engine mechanics:
  - It doesn't need to eat, drink, breathe or sleep, so suffocation, underwater air, starvation and thirst exhaustion don't apply.
  - It has advantage on saves against being poisoned, and is immune to disease and magical aging.
  - It can move through the space of larger creatures.
  - It remains a Humanoid for targeting (Hold Person, Charm Person and so on). No Construct immunities are added.
- **Urchin** background (PHB 2014): Sleight of Hand and Stealth, Disguise kit and Thieves' tools, City Secrets, and starting kit with a pet mouse and a token from your parents. You can rename both items in the wizard.
- **Battle Master** Fighter subclass (PHB):
  - Superiority dice: 4/5/6 dice, growing from d8 to d10 to d12.
  - Maneuvers known: 3/5/7/9. Student of War (tool), Know Your Enemy (level 7) and Relentless (level 15).
- **23 maneuvers**: 16 from the PHB and 7 from Tasha's.
  - 21 are fully automated: on-hit riders, Precision Attack, Riposte, Parry, Brace, Feinting Attack, Rally, Commander's Strike, Bait and Switch, Quick Toss, Evasive Footwork, Lunging Attack, Ambush, and check maneuvers like Tactical Assessment and Commanding Presence.
  - Disarming Attack and Maneuvering Attack are partial: the engine rolls dice and saves, and the DM narrates the rest.
  - Riposte, Parry and Brace can trigger automatically if you switch them on in the Hero tab.
- **Tasha's fighting styles**: Blind Fighting, Interception, Superior Technique, Thrown Weapon Fighting and Unarmed Fighting.
- **Tasha's optional rules**: Customizing Your Origin (reassign racial ASIs, swap racial skills and languages), Martial Versatility at ASI levels, and the feats Skill Expert and Martial Adept (plus Grappler).
- A new fighter starting kit: rapier and shield, leather armor, longbow, two handaxes.

**Rules engine**
- New modular registry (`rules/sources.js`, `rules/expansions.js`). Every race, background, subclass, style, maneuver and feat carries a source tag and prerequisites.
- The host chooses sourcebooks and optional rules per campaign (Settings → Sourcebooks & optional rules). The server enforces this when saving characters and levelling up. No 2024 rules are used.
- Class features never appear before their level, and level-ups apply atomically (all choices validate or nothing changes).
- Size and creature traits (`mech`), plus racial save advantage, are applied to every server-rolled save.
- Breath and suffocation tracking underwater (optional rule, on by default). Creatures that don't breathe or that have water breathing are exempt.
- The Worker rejects AI-requested exhaustion from starvation, thirst, sleeplessness or suffocation for races that are exempt.
- AC bonus effects, "until end of your next turn" effects, goaded and distracted conditions, and Relentless.
- Two-player scaling is now a host toggle.

**Character builder**
- Source badges and filtering, a Customizing Your Origin panel, maneuver picker, glamour form, item renames, and size/speed warnings.
- **Import / export character files** (.json). Characters can be reused across campaigns without being built into the code. `characters/zenyck-fairmaine.json` is an optional example.
- **Private DM notes** and **advancement plan** fields. The AI DM receives them; they're stripped from your companion's view and from non-host backups.
- The level-up wizard handles subclass, maneuvers, Student of War, feats with sub-choices, Martial Versatility and fighting styles.

**AI DM**
- Token-light `RULES IN PLAY` block that only includes rules relevant to the current party and situation, and labels unverified details for DM adjudication.
- `PLAYER-WRITTEN HOOKS FOR THE DM` block, with instructions not to reveal secrets early or decide a character's actions.
- AI character assistance knows the new race and background.

**Fixes**
- Closing sockets after a campaign was deleted no longer throws (`no such table: usage`).
- The wizard settings helper was shadowed by a local variable, which broke the Review step.

**Tests**
- `worker/test/rules.v12.test.mjs` has 22 tests: creation, racial traits, progression, attacks, maneuver spending, rests, underwater and suffocation, opportunity attacks with move-through, and sync and persistence.
- `worker/test/e2e.v12.mjs` has 18 live WebSocket checks: source gating, Zenyck import, private notes, the level-3 Battle Master flow, spending and recovering dice, export and restore.
- `worker/test/ui_v12.py` is a browser test: file import, the level-up UI and host-only toggles.

# v1.1.0 — Workers AI edition

- Replaced third-party AI calls with native Cloudflare Workers AI and schema validation.
- Llama 3.3 70B default, lower usage limits, no automatic paid retries.
- Updated installation scripts, health status and tests.

# Version history

## 1.0.0 (2026-12-06)
First complete release.
- Two-player multiplayer over Cloudflare Durable Objects + WebSockets: 4-letter room codes, secure tokens, presence, reconnection with a resend queue, duplicate protection, device transfer links.
- Character creation wizard covering SRD races, classes and subclasses, 9 backgrounds, 3 ability methods (with server-rolled 4d6), skills, expertise, languages, fighting styles, gear, spells, personality and portraits, plus AI-assisted creation.
- AI Dungeon Master (Claude Sonnet 5.5) with structured tool output, validated state mutations, roll requests, hidden DM rolls, private replies, OOC answers, suggestions and "awaiting" turn indicators.
- Deterministic 5e rules engine: dice, derived stats, damage/healing/death, rests, leveling (XP and milestone) and a level-up wizard.
- Tactical grid combat with automated class features, spells, conditions, cover, opportunity attacks, underwater rules, and enemy/companion AI.
- Inventory, equipment, attunement, party stash and funds, merchants, unidentified items.
- Campaign memory: authoritative state, story log, rolling chronicle (Haiku), retrieved memories, host reference notes, "Previously on…" recaps.
- Parchment map with discovery, quest journal, table-talk chat, companions, ship tracking.
- Procedural art, dice animation, generative audio, text-to-speech, accessibility settings.
- Spending guards (per campaign and global), rate limits, access code, export/restore/delete.
- PowerShell setup/deploy/dev/test scripts, GitHub Actions for Pages (and optional Worker deploy), automated unit, AI-pipeline and two-player end-to-end tests.
