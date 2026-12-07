# Testing

## Automated tests
From the project folder:
```powershell
.\scripts\test.ps1
```
That runs:
1. **Rules engine (v1.0)** (`worker/test/rules.test.mjs`): dice parsing, advantage/disadvantage, every race × class combination building a valid character, derived stats, point buy validation, damage/death/healing, massive damage, Relentless Endurance, resistances, spell slots and rests, level-ups (including ASI and subclass), currency, 20 full simulated combats, spell variety in combat, and rejection of illegal actions (wrong turn, a second action, unreachable moves).
2. **AI pipeline** (`worker/test/dm.test.mjs`): exercises the Workers AI binding request (model, JSON schema, token cap, prompt contents, usage, error handling, summaries, recaps and character assistance) with a stubbed AI.run, plus the mutation guards.
3. **Two-player end-to-end** (`worker/test/e2e.mjs`): starts a local Worker with the offline mock DM and plays a game with two simulated players over real WebSockets, checking 44 things: create/join/room codes, a third player blocked, bad tokens rejected, presence, character validation, server-rolled ability scores, starting gear, the ready gate, the opening narration, quest journal updates, hidden locations, DM roll requests and fairness, private messages, OOC answers, chat, duplicate protection, combat (initiative to victory or defeat), XP, the aftermath, disconnect and reconnect with intact history, shopping, giving items, short rests and hit dice, milestone level-up, out-of-combat and ritual spells, preparing spells, host reference notes, recaps, export without secrets, restore from backup, and deletion.

4. **v1.2 rules** (`worker/test/rules.v12.test.mjs`, 22 tests): Wechselkind and Urchin creation, source gating, Customizing Your Origin, racial traits (no breathing/eating/sleeping, poison, disease, Faerie Glamour, moving through larger creatures), Battle Master progression from 1 to 20 with no early features, maneuver spending and riders, Riposte/Parry/Precision, short-rest recovery, underwater breath and suffocation, opportunity attacks, feats and Martial Versatility, atomic level-ups, private-note filtering and state migration.
5. **v1.2 end-to-end** (`worker/test/e2e.v12.mjs`, 19 checks over real WebSockets): host-only sourcebook toggles, Wechselkind refused when Grim Hollow is off, importing the example character file, renamed keepsakes and tools, private DM notes hidden from the partner, milestone level-ups to a level-3 Battle Master (with too-few-maneuvers rejected), spending a superiority die on a check maneuver, short-rest recovery, non-host export privacy, restore, and migrating a v1.1-style backup.

6. **v1.3 rules** (`worker/test/rules.v13.test.mjs`, 16 tests): every PHB and Saltmarsh background, tool and gear choices, ties, source toggles, ship stat blocks, actions by crew, damage thresholds, speed and pace loss, hazard group checks and result bands, repairs, morale, mutiny, shore leave, shipwright patch, upgrades, ship weapons, crashes, DM ship ops and player ship actions, appendix C monsters, bluerot (including wechselkind immunity), Hool Marshes, Drowned Forest and Dreadwood rules, the Helm of Underwater Action, private content kept out of player views, the v2 → v3 migration and the content stub. Book-only checks are skipped if `book.js` is absent.
7. **v1.3 end-to-end** (`worker/test/e2e.v13.mjs`, 15 checks): tool-choice validation over the wire, PHB and Saltmarsh characters, no secrets in player state, buying a ship, assigning officers, the bosun-only repair guard, an engine-rolled storm, the shipwright patch (and its once-only rule), a Hool Marshes rest check, backup/restore with the ship.

There are also browser tests (`worker/test/ui_e2e.py`, `worker/test/ui_v12.py` and `worker/test/ui_v13.py`; need Python + Playwright). They drive two phone-sized Chrome windows through the whole flow (v1.2: file import, the level-up UI, host-only toggles) and save screenshots.

Local limits: the dev Worker allows 15 campaign creations per network per restart. The test script raises the daily campaign cap with `--var MAX_CAMPAIGNS_PER_DAY:50`. If you rerun the suites many times, restart `wrangler dev`.


## Manual test checklist (two phones)
- [ ] Host creates a campaign and shares the invite link. Player 2 joins via the link and via a typed code.
- [ ] Both create characters (one manually, one with ✨ AI help) and the game starts only after both tap Ready.
- [ ] Each mode works: Do / Say / Ask DM / Secret. Only the sender sees the Secret reply.
- [ ] A roll request appears only for the right player, and the dice animation shows the modifier and total.
- [ ] Start a fight ("I draw my sword and attack the smugglers"). Roll initiative, move, attack, cast, use an ability, end your turn, and confirm enemies take their turns.
- [ ] Turn airplane mode on for 20 seconds mid-game, then off. The app reconnects and nothing is lost.
- [ ] Close the browser, reopen it, and tap **Resume**.
- [ ] Settings → Move my seat → open the link on a laptop and confirm you control the same character.
- [ ] Ask for a rest, spend a Hit Die, then level up when available.
- [ ] Download a backup, restore it from the home screen, and confirm a new room code with the same story.
- [ ] (v1.2) Import `characters/zenyck-fairmaine.json` in the wizard, check the review (Wechselkind · Urchin, Stitch, signet ring), and confirm your partner's Party tab doesn't show the private DM notes.
- [ ] (v1.2) At level 3, choose Battle Master, pick 3 maneuvers and a tool. In a fight, use Precision Attack on a miss and let Riposte trigger. Take a short rest and confirm the dice return.
- [ ] (v1.3) Build a Folk Hero (pick artisan's tools and a heroic deed) and a Shipwright. Ask the DM for a ship, assign officers in the Party tab, sail into a storm and read the rolls. Patch the hull with the Shipwright.
- [ ] (v1.2) As host, turn Grim Hollow off and confirm the Wechselkind can no longer be picked for new characters.
