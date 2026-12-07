# 🌊 Ghosts of Saltmarsh: Two-Player AI Dungeon Master

A two-player **Dungeons & Dragons 5e (2014)** campaign you play from your own phones, with Cloudflare-hosted Llama as the Dungeon Master. One player hosts and gets a **4-letter room code**. The other player enters it, and you're both in the same campaign in real time. Neither of you has to be the DM.

- **Frontend:** a static PWA on **GitHub Pages**. Nothing to install, and it works in iPhone and Android browsers.
- **Backend:** a **Cloudflare Worker** with **Durable Objects** (one SQLite database per campaign) and **WebSockets**.
- **AI DM:** **Cloudflare Workers AI**, called only through the native backend binding. No separate AI API key.
- **Rules:** a deterministic 5e rules engine owns every number (dice, HP, AC, slots, combat). The AI interprets what you want to do and narrates the result. It can change the game only through validated state changes.

```
 Phone A ─┐                         ┌─ CampaignRoom Durable Object (per campaign)
          ├─ WebSocket ─► Worker ───┤   • SQLite: state, story log, memories, notes, usage
 Phone B ─┘   (GitHub Pages PWA)    │   • rules engine (dice, combat, inventory, leveling)
                                    │   • AI DM pipeline ──► Cloudflare Workers AI
                                    └─ Directory Durable Object: room codes + global spend caps
```

## Features

| Area | What you get |
|---|---|
| Multiplayer | 4-letter room codes and secure session tokens. Live sync, presence, reconnect, and resume on another day or another device (transfer link). |
| Character creation | 10-step wizard with explanations: 9 SRD races (plus subraces) and the **Wechselkind** (Grim Hollow), all 12 classes with an SRD subclass each plus the **Battle Master** (PHB), **all 13 Player's Handbook backgrounds** plus the four **Ghosts of Saltmarsh backgrounds** (Fisher, Marine, Shipwright, Smuggler) with tool choices and Saltmarsh ties, and standard array / point buy / server-rolled 4d6-drop-lowest. It also covers skills, expertise, languages, Tasha's fighting styles, maneuvers, **Customizing Your Origin**, starting gear, cantrips and spells, personality, and a portrait (crest or uploaded photo). You can write **private notes for the DM** and **import or export character files**. There's an optional **AI "build it for me"** button. Both players must tap Ready before the game starts. |
| Character sheet | HP, temp HP, AC, abilities, saves, skills, attacks, spell slots, resources, conditions, hit dice, death saves, inspiration, XP, and features. Tap any stat to get a plain-language explanation. |
| AI Dungeon Master | Narrates, voices NPCs, sets DCs, requests rolls, makes hidden rolls, runs rests, awards XP and loot, tracks time and weather, and gives situational action suggestions. Supports **Do / Say / Ask the DM (out of character) / Secret** modes and private DM replies. It never decides what your character does. |
| Dice | Animated d4 to d100 rolls, generated on the server with crypto randomness. Handles advantage/disadvantage, crits, halfling luck, reliable talent, inspiration and bardic dice, plus a free dice tray. |
| Combat | Initiative, a 12×9 tactical grid with movable tokens, actions, bonus actions, reactions, movement, opportunity attacks, cover, difficult terrain, conditions, concentration, resistance/immunity/vulnerability, death saves, and underwater rules. Many class features are automated, including 23 Battle Master maneuvers (Riposte, Parry, Precision, Trip, Menacing…): Sneak Attack, Rage, Divine Smite, Extra Attack, Action Surge, Second Wind, Flurry, Stunning Strike, Lay on Hands, Breath Weapon, Turn Undead, Shield, Uncanny Dodge, Hellish Rebuke and more. Enemies and companions are run by tactical AI. You can still type creative actions for the DM to resolve. |
| Inventory | Equip and unequip, attunement (max 3), consumables, giving items to your partner, a shared party stash and party funds, merchants (buy, and sell at half price), examining or identifying mysterious items, and protection against duplicate unique items. |
| Progression | XP or milestone leveling. The level-up wizard covers HP (roll or average), subclass, ASI or feat (Skill Expert, Martial Adept, Grappler), new spells and cantrips, expertise, invocations, metamagic, fighting styles, maneuvers, Student of War and Martial Versatility. Nothing appears before its level. |
| Sourcebooks | 2014 rules only. The host picks which books and optional rules are allowed per campaign (PHB, DMG, MM, Tasha's, Ghosts of Saltmarsh and Grim Hollow on by default; Xanathar's optional). The server enforces it. See [docs/SOURCES.md](docs/SOURCES.md). |
| Memory | The database is the source of truth. It keeps structured state (quests, clues, NPCs and their attitudes, locations, secrets, time, ship, companions), the full story log, a rolling AI-written chronicle, retrieved long-term memories, and **your own campaign notes**. When you return, you get a "Previously on your adventure…" recap. |
| World | A parchment map that reveals locations as you find them, a quest journal (quests, clues, people, private notes, searchable story), table-talk chat and NPC companions. |
| Ships & the sea | Ghosts of Saltmarsh appendix A run by the server: six ship types with hull/helm/sails/oars/weapons, damage thresholds, crew quality, officer roles you assign, storms and other hazards rolled for every officer and the crew, repairs, morale, mutiny, upgrades and ship weapons. |
| Book content | A private digest of chapter 1 and the appendixes (NPCs and their secrets, places, regions with their special rules, ~57 appendix C creatures, bluerot) that only the AI DM sees. It stays on your PC and in your Worker, never on GitHub ([details](docs/BOOK-CONTENT.md)). |
| Look & feel | Dark nautical fantasy UI with procedurally generated scene art (tavern, docks, sea, haunted house, marsh, caves, underwater…) that changes with time of day and weather. Also includes portraits, item art, generative ocean ambience and music, sound effects, and optional read-aloud narration. |
| Settings | Text size, reduced motion, music/SFX volume, text-to-speech, narration length, difficulty, tone, beginner vs. tabletop terminology, leveling mode, and showing DCs. |
| Safety & cost | Per-campaign and global daily limits on AI calls and spend, rate limiting, an optional access code to create campaigns, duplicate-message protection, backup/export/restore, and delete. |

## Quick start (Windows)

1. Install **Node.js 22+** and **Git**. Create free **Cloudflare** and **GitHub** accounts.
2. Unzip this project. Open PowerShell in the folder and run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
   ```
   This logs you in to Cloudflare, sets up the native Workers AI binding, deploys the Worker, and writes `frontend/config.js`.
3. Create an empty GitHub repo and run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\deploy-frontend.ps1 -RepoUrl https://github.com/<you>/saltmarsh.git
   ```
4. On GitHub, go to **Settings → Pages → Source = GitHub Actions**.
5. Open `https://<you>.github.io/saltmarsh/` on both phones. One of you taps **Create Campaign**, and the other enters the code.

Full step-by-step guide: **[docs/INSTALL.md](docs/INSTALL.md)**. Upgrading? See **[docs/UPGRADE-1.3.md](docs/UPGRADE-1.3.md)** (just redeploy; saves migrate automatically). To try it locally for free with the built-in offline mock DM, run `.\scripts\dev.ps1`.

## Ghosts of Saltmarsh content

This project **does not include text from the published adventure**. The DM works from an *original* high-level campaign outline (server-side, so players can't read spoilers), the model's general knowledge of the setting, and **your own legally obtained notes**. As host, go to **Settings → Campaign reference** and paste or upload chapter summaries, NPC lists and the like. The DM searches them every turn and prefers them over improvisation. It is told never to present improvised material as official.

## Costs (estimate)

Start on Cloudflare Workers Free: Workers AI includes 10,000 neurons/day, shared across the account, resetting at midnight UTC. Once exhausted on Free, calls fail rather than billing overages. On Workers Paid, overages are $0.011/1,000 neurons above the free allocation (plus the plan and other resource costs).

Default: `@cf/meta/llama-3.3-70b-instruct-fp8-fast` for DM and helper calls, $0.293 / million input tokens and $2.253 / million output tokens. A 6,000-input / 450-output-token turn costs about $0.00277 gross; 120–200 such calls cost $0.33–$0.55 before free allocation, excluding extra summaries and helper calls. Actual usage varies.

New limits: 200 AI calls / $0.75 estimated gross per campaign per UTC day; 250 calls / $1.00 globally; 5 new campaigns per day; 1,200 output tokens per DM call. These application guards are not a guaranteed provider billing cap (usage may be estimated, calls can overlap across rooms, and other Workers on the account are separate). No automatic retries. Set a private ACCESS_CODE. See [pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [installation](docs/INSTALL.md).

## Project layout

```
frontend/            GitHub Pages site (no build step)
  index.html, sw.js, manifest.webmanifest, config.js (Worker URL), css/, icons/
  js/main.js         boot, routing, home & lobby          js/net.js  WebSocket client + reconnect
  js/ui/*.js         wizard, adventure+combat, sheet, inventory, spells, map, journal, party, settings, art, dice, audio
  js/rules/*.js      shared rules engine + SRD data (also imported by the Worker)
                     sources.js = sourcebook/optional-rule registry, expansions.js = PHB/Tasha's/Grim Hollow options,
                     saltmarsh.js = PHB + Saltmarsh backgrounds and items, ships.js = ships and sea hazards
worker/              Cloudflare Worker
  src/index.js       HTTP API + routing             src/campaign-room.js  per-campaign Durable Object
  src/directory.js   room codes + global caps       src/dm.js             prompts, Workers AI, mock DM
  src/mutations.js   validated AI state changes     src/state.js          schema migrations, player views
  src/campaign.js    original campaign outline (server-only)
  src/rules-context.js  compact per-party rules summary for the DM prompt
  src/sea.js         ship ops, regions, bluerot    src/content/          private book digest (book.js, git-ignored) + stub
  migrations/*.sql   schema reference               test/                 unit, AI-pipeline, e2e tests
scripts/             PowerShell: setup, deploy-worker, deploy-frontend, dev, test (+ serve.mjs)
characters/          optional example character files (import in the wizard; not part of the game)
docs/                INSTALL, UPGRADE-1.3, UPGRADE-1.2, SOURCES, BOOK-CONTENT, HOW-TO-PLAY, ARCHITECTURE, TESTING, TROUBLESHOOTING
```

## Licensing

Code: MIT (see `LICENSE`). Rules content is from the **System Reference Document 5.1** by Wizards of the Coast LLC, licensed under **CC-BY-4.0** (see `NOTICE`). Options from the PHB, Tasha's and Grim Hollow are short functional summaries in this project's words, not book text; you should own the books you enable. *Dungeons & Dragons* and *Ghosts of Saltmarsh* are trademarks of Wizards of the Coast. This is an unofficial fan project for personal use, and isn't affiliated with or endorsed by Wizards of the Coast. All art, music and sound are generated procedurally.
