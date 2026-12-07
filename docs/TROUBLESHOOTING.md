# Troubleshooting

| Symptom | Fix |
|---|---|
| **"Can't reach the game server"** on the home screen | Check `frontend/config.js` has your Worker URL (no trailing slash). Open `<worker-url>/api/health` in a browser; you should see `{"ok":true…}`. New `workers.dev` subdomains can take a minute or two to appear in DNS. |
| **"Origin not allowed"** | Add your site's origin (e.g. `https://you.github.io`) to `ALLOWED_ORIGINS` in `worker/wrangler.toml`, then run `.\scripts\deploy-worker.ps1`. For local testing, `worker/.dev.vars` sets `ALLOWED_ORIGINS=*`. |
| **"Wrong access code"** | The code is only needed to *create* campaigns. Reset it with `npx wrangler secret put ACCESS_CODE` (from `worker/`), or remove it with `npx wrangler secret delete ACCESS_CODE`. |
| **Workers AI binding missing** | Check `[ai]` with `binding = "AI"` in `worker/wrangler.toml`, redeploy, and check `/api/health`. |
| **Workers AI model error** | Check the model ID and availability in https://developers.cloudflare.com/workers-ai/models/ and redeploy. |
| **"…429 / overloaded"** | No automatic retries. Check quota and logs, then tap **Retry** when appropriate. |
| **"Daily AI budget/call limit reached"** | Raise `DAILY_BUDGET_USD` / `MAX_AI_CALLS_PER_DAY` (per campaign) or the `GLOBAL_*` values in `wrangler.toml`, then redeploy. The limits reset at 00:00 UTC. |
| **The DM says offline demo DM** | `MOCK_AI` is `1`. Set `MOCK_AI = "0"` and redeploy. |
| `wrangler deploy` complains about **Durable Objects / migrations** | Make sure you're using the included `wrangler.toml` (it declares `new_sqlite_classes`, which works on the free plan). If you renamed the Worker after a previous deploy, keep the `[[migrations]]` block unchanged. |
| `setup.ps1` **"running scripts is disabled"** | Run it as shown: `powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1`. |
| **GitHub Pages shows 404** | Settings → Pages → Source must be **GitHub Actions**, and the "Deploy frontend" action must have succeeded (Actions tab). The URL is case-sensitive: `https://you.github.io/<repo-name>/`. |
| **Old version still showing after an update** | The service worker caches the app shell. Close every tab of the site and reopen it, or pull to refresh twice. On iOS home-screen apps, close and reopen the app. |
| **"Campaign already has two players"** | If you're one of them, use your device transfer link (Settings), or have the host tap *Free seat 2* and rejoin with the code. |
| **Lost the campaign on a new phone** | Use Settings → *Move my seat to another device* from the old device. If the old device is gone, the host can free your seat so you can rejoin with the code. |
| **No sound on iPhone** | iOS only allows audio after you tap the screen, and the silent switch mutes web audio. Check Settings → Sound. |
| Combat seems stuck on "Roll initiative" | Tap **Start without them** (initiative auto-rolls after 45 s anyway). |
| A player went offline mid-roll | The other player can tap **Roll for them** (an auto-roll that's labeled in the log). |

**Logs:** run `npx wrangler tail` from `worker/` to see live server logs while you play.
**Starting over:** host → Settings → *Delete campaign permanently*. To remove everything on Cloudflare, run `npx wrangler delete` from `worker/`.

Workers AI quota exhausted? On Free, wait for midnight UTC or deliberately upgrade. The app does not automatically switch providers or retry paid requests.
