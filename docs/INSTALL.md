# Windows installation — Cloudflare Workers AI edition

## 1. Prerequisites

Install Node.js LTS (22 or newer) from https://nodejs.org/ and Git for Windows from https://git-scm.com/download/win. Create accounts at https://github.com and https://dash.cloudflare.com. No Anthropic or other third-party AI subscription or API key is needed. Start with Cloudflare Workers Free to avoid AI overage bills; if your account already uses Workers Paid, usage above the shared free quota can be charged.

Unzip the archive. Open the `saltmarsh` folder containing `frontend`, `worker`, `scripts` and `.github`. Open PowerShell there (type `powershell` into File Explorer's address bar). Check `node -v` and `git --version`.

## 2. Deploy the backend

Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

- Sign in to your Cloudflare account in the browser if requested. If you have multiple accounts, select the intended one. If prompted, register a `workers.dev` subdomain.
- Enter your GitHub username when requested. This restricts browser origins to your Pages origin and localhost. It is not an authentication mechanism.
- The script deploys `saltmarsh-dm` with the `AI`, `CAMPAIGN` and `DIRECTORY` bindings. It then asks you to set a private access code; accept the default and enter a strong password. This prevents strangers from creating campaigns. Never reuse a personal password.
- The script copies the actual Worker URL into `frontend/config.js` and performs a health check.

If you already deployed the original project and want to preserve its campaigns, use the same Cloudflare account and Worker name and keep the migration tag unchanged. Back up important campaigns via Settings before redeploying. If the name belongs to an unrelated Worker, change `name` in `worker/wrangler.toml` before deploying. Do not delete an existing Worker to upgrade it.

### Verify the Worker

In a browser open `https://saltmarsh-dm.YOUR-SUBDOMAIN.workers.dev/api/health` (replace with the actual URL). The response should show `ok: true`, `provider: cloudflare-workers-ai`, `aiBound: true`, `mockAI: false`, `accessCodeRequired: true` and the Llama model ID. This verifies configuration, not a live inference.

In Cloudflare, go to Workers & Pages > saltmarsh-dm > Bindings (or Settings > Bindings). Check that Workers AI is bound as `AI` and that the two Durable Objects exist. They are created through Wrangler; no separate D1 database, API key, AI Gateway, or Worker is required. Do not create an additional Worker just for AI.

If the setup script fails, from the root folder run these commands individually:

```powershell
cd worker
npm ci
npm test
npx wrangler login
npx wrangler deploy
npx wrangler secret put ACCESS_CODE
cd ..
```

Before manual deployment edit `worker/wrangler.toml`: replace `ALLOWED_ORIGINS = "*"` with `ALLOWED_ORIGINS = "https://YOUR-USERNAME.github.io,http://localhost:8080"`. After deployment, manually edit `frontend/config.js` to contain your real Worker URL:

```js
window.SALTMARSH_CONFIG = { WORKER_URL: "https://saltmarsh-dm.YOUR-SUBDOMAIN.workers.dev" };
```

## 3. Publish the frontend on GitHub Pages

1. Go to https://github.com/new and create an empty public repository named `saltmarsh` (no README, license or .gitignore). Public repositories support GitHub Pages on GitHub Free. The repo will expose the original server-side campaign outline and source code to anyone who browses GitHub, even though the live website serves only `frontend`. Never commit private campaign notes or passwords. If you need source secrecy, use an eligible private repository instead.
2. Copy the HTTPS repository URL. Run from the extracted project root, replacing `YOUR-USERNAME`:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\deploy-frontend.ps1 -RepoUrl https://github.com/YOUR-USERNAME/saltmarsh.git
```

3. If Git asks for identity, use `git config user.name "Your Name"` and `git config user.email "your-email@example.com"`, then rerun. Authenticate to GitHub when Git Credential Manager prompts.
4. On GitHub, open the repository > Settings > Pages > Build and deployment > Source > GitHub Actions. The archive includes `.github/workflows/pages.yml`, which publishes only the `frontend` folder.
5. Under Actions, open **Deploy frontend to GitHub Pages** and select **Run workflow** on `main` if the first run failed or did not start. Wait for the green successful run, then visit `https://YOUR-USERNAME.github.io/saltmarsh/` (or the URL in Settings > Pages).

If you already have a GitHub repository with commits, clone it first, copy the revised files into that clone, and commit/push normally rather than force-pushing. Keep your existing configured Worker URL and origin. Reuse the existing Worker name to preserve server-side progress.

## 4. Test on two phones

Open the Pages URL on each phone. Player 1 creates a campaign with the private access code and shares the four-letter room code; player 2 joins. Create both characters, ready up and begin. Try an action, a skill roll, and a refresh/reconnect on both devices. Verify that the narration responds creatively to an action instead of repeating demo content. Watch Cloudflare Workers AI usage and Worker logs. The live AI call is the test that the deployed model actually accepts the schema. If errors occur, run `npx wrangler tail` from `worker` and see TROUBLESHOOTING.md. No automatic retries are made; the UI has Retry.

Add to Home Screen on iPhone (Safari Share menu) or Install app on Android if available. Campaign data is stored on the backend, not GitHub. Upload privately obtained reference notes via host Settings > Campaign reference, not the public repository. The original project contains an original campaign outline, not the complete published adventure.

## 5. Costs and configuration

In `worker/wrangler.toml`:

| Setting | Default |
|---|---|
| DM_MODEL / SUMMARY_MODEL | @cf/meta/llama-3.3-70b-instruct-fp8-fast |
| MAX_OUTPUT_TOKENS | 1200 |
| MAX_AI_CALLS_PER_DAY | 200 per room |
| DAILY_BUDGET_USD | 0.75 per room, estimated gross |
| GLOBAL_MAX_AI_CALLS_PER_DAY | 250 across rooms |
| GLOBAL_DAILY_BUDGET_USD | 1.00 estimated gross across rooms |
| MAX_CAMPAIGNS_PER_DAY | 5 |
| PRICE_DM_IN / PRICE_SUMMARY_IN | 0.293 per million tokens |
| PRICE_DM_OUT / PRICE_SUMMARY_OUT | 2.253 per million tokens |
| MOCK_AI | 0 (1 enables demo) |

All daily counters reset at midnight UTC. Costs are estimates before the free allocation, not a hard provider billing limit. Cloudflare Workers Free includes 10,000 neurons daily shared across the account. On Free inference stops at the limit; Workers Paid costs at least $5/month and charges AI overages at $0.011/1,000 neurons. At 6,000 input and 450 output tokens, each default model call costs roughly $0.00277 gross (~252 neurons). 120–200 calls cost $0.33–$0.55 gross; extra helpers/summaries and other resource charges are not included. Actual context lengths vary. The default cap is adequate for modest sessions, but a long game may hit the free quota first. Keep the access code enabled.

Pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/ and https://developers.cloudflare.com/workers/platform/pricing/. Model: https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/. This model supports Cloudflare's JSON Schema mode. Changing models is not just a pricing change: verify schema compatibility and set the corresponding PRICE variables. The adapter has not been live-tested against alternative models.

## 6. Updates and local tests

Upgrading: see [UPGRADE-1.3.md](UPGRADE-1.3.md) (and [UPGRADE-1.2.md](UPGRADE-1.2.md) if coming from 1.1). Just redeploy the Worker and the frontend; no Wrangler migration is needed.


Worker changes: `powershell -ExecutionPolicy Bypass -File .\scripts\deploy-worker.ps1`. Frontend changes: `powershell -ExecutionPolicy Bypass -File .\scripts\deploy-frontend.ps1 -Message "Update game"`. Run both if necessary. Keep `.github`, `frontend` and `worker` together: the Worker imports the shared frontend rules engine. To rotate the campaign password, run `npx wrangler secret put ACCESS_CODE` in the worker folder.

Unit tests: `cd worker; npm test` (no account or AI calls needed). Local demo: `powershell -ExecutionPolicy Bypass -File .\scripts\dev.ps1`. Open http://localhost:8080 and use http://localhost:8787 as server. `-RealAI` uses actual Workers AI and consumes account quota. Local Workers AI binding may require Cloudflare login even for the mock setup depending on Wrangler version; the unit tests do not. For existing original deployments, you can remove an obsolete Anthropic secret after verifying the new Worker (`npx wrangler secret delete ANTHROPIC_API_KEY`), but it is not used by the revised code.
