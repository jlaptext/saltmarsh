# Upgrading to v1.3 (Ghosts of Saltmarsh book content)

1. **Back up** any campaign you care about (Settings → Download backup).
2. **Unzip v1.3 over your project folder.** Keep your own `frontend/config.js`, `worker/wrangler.toml` (if you changed it) and `worker/.dev.vars`.
   - The zip includes the private file `worker/src/content/book.js`. Keep it in place. It is listed in `.gitignore`, so it never reaches GitHub.
3. **Deploy the Worker:** `powershell -ExecutionPolicy Bypass -File .\scripts\deploy-worker.ps1`
   - The script runs the tests first. They confirm the book content is present ("16 v1.3 rule tests passed" with no "skipped" note).
4. **Publish the frontend:** `powershell -ExecutionPolicy Bypass -File .\scripts\deploy-frontend.ps1 -Message "v1.3 Saltmarsh book content"`
   - The service worker is now `saltmarsh-v1.3.0-saltmarsh-book`, so phones refresh on their next visit. If a phone still shows the old background list, close and reopen the tab.
5. **Check it.** In a new campaign, the Background step should list the PHB backgrounds, then Fisher, Marine, Shipwright and Smuggler marked **GoS**.

## What migrates automatically (state v2 → v3)
- Characters who used the old house **Fisher** or **Smuggler** become **Coastal Fisher (house)** or **Cove Runner (house)**, with identical skills and features, so no sheet changes. New characters get the book versions.
- An old single-number ship record becomes the nearest stat block (rowboat, keelboat, sailing ship or warship). Hull damage carries over proportionally, and the old crew names and upgrade notes are kept.
- New map places are added (the Dreadwood, Drowned Forest, Silverstand, the ruined tower, the Snapping Line). Seaton moves to the east, as in the book.
- No Durable Object or Wrangler migration is needed.

## Keeping book content private
- **Public (GitHub and the players' web app):** rules mechanics only. That means background skills, tools and feature summaries; ship stat numbers and procedures; item effects. All are short summaries in this project's words.
- **Private (your PC and your Worker only):** `worker/src/content/book.js`. It holds the DM digest (NPC secrets, the Scarlet Brotherhood plot, locations, encounters, underwater sites), the appendix C monster stat blocks, the DM detail behind each Saltmarsh tie, and the region rules.
  - The DM prompt reads it on the server. Player views and non-host backups never include it.
- **Fresh clone without the file:** `npm test`, `deploy-worker.ps1`, `setup.ps1` and `dev.ps1` copy `book.stub.js` into its place. The game still works, just without the book content. To restore it, copy your `book.js` back and redeploy.
- **Optional GitHub Action deploy:** it runs from the repo, so it deploys **without** the book content. Use `deploy-worker.ps1` from your PC to include it.
- **Spoilers:** the host's full backup file contains the whole campaign state, as before. Don't open it if you want to avoid spoilers.

## Configuration
Nothing new to configure. Sourcebook toggles still live in the campaign: Settings → Sourcebooks & optional rules, host only. Turning off **GoS** hides the four Saltmarsh backgrounds for new characters. Turning off **House** hides the older house-written backgrounds.

## Local tests
```powershell
.\scripts\test.ps1
```
This runs all unit tests, then all three end-to-end suites with the mock DM. Browser tests are optional: serve `frontend` on :8080, then run `python worker/test/ui_v13.py` (and `ui_v12.py`, `ui_e2e.py`).
