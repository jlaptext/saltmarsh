# Installing or upgrading to v1.2

## New install
Follow [INSTALL.md](INSTALL.md) as before. v1.2 needs nothing new: the same Cloudflare account, the same Workers AI binding (`[ai] binding = "AI"`) and the same GitHub Pages site.

## Upgrading an existing v1.1 deployment

1. **Back up.** In the app, go to Settings → Download backup for each campaign you care about. This is optional but recommended.
2. **Replace the files.** Unzip v1.2 over your project folder. Keep your own:
   - `frontend/config.js` (your Worker URL)
   - `worker/wrangler.toml` *if you changed the name, origins or limits*. v1.2 doesn't change wrangler.toml, so you can keep yours as is.
   - `worker/.dev.vars` (local only; never committed)
3. **Deploy the Worker:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\deploy-worker.ps1
   ```
   or `cd worker; npx wrangler deploy`.
4. **Publish the frontend:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\deploy-frontend.ps1 -Message "v1.2 rules expansion"
   ```
   The service worker version changed (`saltmarsh-v1.2.0-rules-expansion`), so phones pick up the update on their next visit. If a phone shows the old wizard, close and reopen the tab.
5. **Check it.** Open `https://<your-worker>/api/health`. Then create a test character and confirm Wechselkind and Urchin appear with GH and PHB badges.

### Migration
- **No Durable Object migration.** No new classes were added, so leave the `[[migrations]]` tags in wrangler.toml unchanged.
- **Campaign state upgrades automatically** from v1 to v2 the first time each campaign loads (`migrateState` in `worker/src/state.js`). It adds the default sourcebook and optional-rule settings and new character fields (maneuvers, private notes and so on). Existing characters are unchanged.
- Old backups restore fine. They're migrated the same way on import.

### Secrets and configuration
- There are still **no API keys** for the AI. Workers AI is reached through the backend binding. The only secret is the optional `ACCESS_CODE`, set with `npx wrangler secret put ACCESS_CODE`.
- Never commit `worker/.dev.vars` or `worker/wrangler.mock.toml`. Both are in `.gitignore`.
- **Hidden information stays server-side.** The campaign outline, undiscovered locations, hidden rolls and each player's **private DM notes** are only sent to the AI and to their owner. Your companion's view and non-host backups strip them.
  - The *host's* full backup still contains everything, including the campaign outline and your companion's private notes, because a restore needs it. Don't open backup files if you want to avoid spoilers.
- New per-campaign settings live in the campaign itself (host-only): **Settings → Sourcebooks & optional rules**. Nothing new goes in wrangler.toml.

## Using a prepared character file (for example Zenyck)
`characters/zenyck-fairmaine.json` is an **optional** file. Nothing in it is built into the game.

1. Copy it to your phone (email it to yourself, or use iCloud or Google Drive).
2. In the lobby, tap Create your character → **Import a character file** and choose it.
3. Step through the wizard to review every choice, then save.

The private DM notes in the file (Fairmaine family, creator, pursuers, no early reveals, never deciding Zenyck's actions) go only to the AI DM. The level-3 Battle Master plan is a reminder, not enforced. You still choose subclass, maneuvers and tools in the level-up wizard. To reuse a character elsewhere, go to Hero → **Export character file**.

## Local testing
```powershell
.\scripts\test.ps1
```
This runs the unit tests, then starts `wrangler dev` with the mock DM and runs both end-to-end suites. The local test raises the daily campaign limit with `--var MAX_CAMPAIGNS_PER_DAY:50`. Your deployed limit stays at 5.

Browser tests (optional, need Python and Playwright): serve `frontend` on :8080, then run `python worker/test/ui_e2e.py` and `python worker/test/ui_v12.py`.
