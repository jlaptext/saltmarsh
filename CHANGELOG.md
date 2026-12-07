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
