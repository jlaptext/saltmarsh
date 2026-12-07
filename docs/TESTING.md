# Testing

## Automated tests
From the project folder:
```powershell
.\scripts\test.ps1
```
That runs:
1. **Rules engine** (`worker/test/rules.test.mjs`): dice parsing, advantage/disadvantage, every race × class combination building a valid character, derived stats, point buy validation, damage/death/healing, massive damage, Relentless Endurance, resistances, spell slots and rests, level-ups (including ASI and subclass), currency, 20 full simulated combats, spell variety in combat, and rejection of illegal actions (wrong turn, a second action, unreachable moves).
2. **AI pipeline** (`worker/test/dm.test.mjs`): exercises the Workers AI binding request (model, JSON schema, token cap, prompt contents, usage, error handling, summaries, recaps and character assistance) with a stubbed AI.run, plus the mutation guards.
3. **Two-player end-to-end** (`worker/test/e2e.mjs`): starts a local Worker with the offline mock DM and plays a game with two simulated players over real WebSockets, checking 44 things: create/join/room codes, a third player blocked, bad tokens rejected, presence, character validation, server-rolled ability scores, starting gear, the ready gate, the opening narration, quest journal updates, hidden locations, DM roll requests and fairness, private messages, OOC answers, chat, duplicate protection, combat (initiative to victory or defeat), XP, the aftermath, disconnect and reconnect with intact history, shopping, giving items, short rests and hit dice, milestone level-up, out-of-combat and ritual spells, preparing spells, host reference notes, recaps, export without secrets, restore from backup, and deletion.

There's also a browser test (`worker/test/ui_e2e.py`, needs Python + Playwright) that drives two phone-sized Chrome windows through the whole flow and saves screenshots.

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
