# Owner actions: activate the Central AI Gateway on the production Worker

This is the owner-facing checklist for turning on the Central AI Gateway key in production and for fixing the separate Cloudflare D1 permission. **Never paste the API key into this chat, a GitHub issue, a commit, a log, a screenshot or a file.** No key value is stored in this repository.

## 1. Verified production Worker identity

Checked from `wrangler.toml`, the latest successful Wrangler deploy log and `GET /health`:

| Item | Value |
| --- | --- |
| Worker name | **`ravanplus-chat`** |
| Cloudflare environment | **default / production** (top-level `wrangler.toml`; there are no `[env.*]` sections) |
| Workers URL | `https://ravanplus-chat.hrshahravi.workers.dev` |
| Health URL | `https://ravanplus-chat.hrshahravi.workers.dev/health` |
| Chat endpoints | `POST /chat`, `POST /chat/stream` |
| Compatibility date | `2026-12-01` |
| `workers_dev` | `true` |
| Plain variables (`[vars]`) | `ALLOWED_ORIGIN = "https://hrshahravi.github.io"`, `AIGAMERIA_MODEL = "petros-auto"` |
| Gateway target (code) | `https://aigameria.com/v1/chat/completions`, default model `petros-auto` |
| Secret required | **`AIGAMERIA_API_KEY`** (Cloudflare Worker Secret) |
| Current secret state | **missing** — `/health` reports `"ai":false,"gateway":false` |
| D1 binding | omitted from the deployed Worker until the Cloudflare token has `D1:Edit` (`db:false`) |

The deployed Worker log at the last code deploy listed only the two plain variables above; no secret binding was attached, which matches `/health`.

## 2. Add `AIGAMERIA_API_KEY` as a Cloudflare Worker Secret

### Recommended: Cloudflare dashboard

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Open the Worker named **`ravanplus-chat`** (the production Worker above; do not create a new Worker or use a preview name).
3. Go to **Settings → Variables and Secrets** (older dashboard label: **Settings → Variables**).
4. Click **Add** and enter:
   - **Variable name:** `AIGAMERIA_API_KEY` (exactly; uppercase, underscores)
   - **Type:** **Secret** (encrypted, not a plain-text variable)
   - **Value:** the key from the gateway operator — paste it only into this field
5. Save / Deploy the change.
6. Tell the operator **"AIGAMERIA_API_KEY is configured on ravanplus-chat"** — never send the key value itself.

### Alternative: Wrangler from a trusted desktop

From the repository folder with `wrangler.toml` naming `ravanplus-chat`:

```bash
npx wrangler@4 secret put AIGAMERIA_API_KEY
```

Wrangler prompts for the value and sends it directly to Cloudflare. Do not pass the key as a command-line argument or put it in shell history. If your shell profile or CI has a GitHub secret of the same name, the *Worker deploy* workflow also syncs it; a direct Cloudflare Secret is left untouched by deployments.

## 3. What happens after the owner confirms

The operator will:

1. Rerun **Worker deploy** (or confirm the dashboard save already deployed a new version of `ravanplus-chat`).
2. Require the live health check to report both flags before calling the integration successful:

   ```bash
   curl -s https://ravanplus-chat.hrshahravi.workers.dev/health
   ```

   Required result (other flags may still be false until D1/secrets are fixed):

   ```json
   {"ok":true,"ai":true,"gateway":true,"provider":"aigameria","model":"petros-auto","rooms":8,"thinking":"off","db":false,"google":false,"booking":false,"clinic":false}
   ```

   If `ai` or `gateway` is still `false`, the secret is not attached to the production Worker or its name is not exactly `AIGAMERIA_API_KEY`; do not declare success.
3. Run actual Persian conversations through the gateway: text `POST /chat` in each of the eight rooms (`child-adolescent`, `clinical-psychology`, `individual-therapy`, `couples-family`, `sex-therapy`, `anxiety-stress`, `trauma-grief`, `addiction`), and `POST /chat/stream` for SSE streaming, checking room echo, preserved history and Persian text.
4. Run the three verification workflows:
   - **Live conversation check** — 40 Persian messages, five per room, against the deployed Worker.
   - **Clinical audit** — 80 Persian scenarios, ten per room, against the deployed Worker.
   - **Model evaluation** — 13 synthetic scenarios; the workflow now evaluates through the deployed Worker `/chat` (using the Cloudflare Secret) and checks `/health` for `ai:true` and `gateway:true` before starting, so no second copy of the key is needed in GitHub.
5. Record the results in `docs/production-status.md` and never write the key value in any file.

The Worker deploy workflow itself now checks `/health` after deployment and emits a warning + job summary if `ai:true`/`gateway:true` is absent; it does not invent a credential or fail the rest of the deployment.

## 4. Separate issue: D1:Edit and the Cloudflare API token

This is independent of the AI Gateway key and does not block `/chat` once the gateway secret exists.

### Diagnosis (from the Worker deploy log)

- The deploy token can authenticate (`wrangler whoami` succeeds) and can upload the Worker.
- `wrangler d1 list` and `wrangler d1 create` fail with:

  ```
  A request to the Cloudflare API (/accounts/***/d1/database) failed.
  Authentication error [code: 10000]
  ```

- The deploy workflow therefore removes the `[[d1_databases]]` binding from the working copy before deploying, so the live Worker has **no `DB` binding**: `/health` shows `db:false`, and `/session`, `/me/profile`, `/me/conversations`, `/me/case`, `/me/shares`, `/therapist/*` and `/api/requests` answer 503.
- The `wrangler whoami` warnings about `User -> User Details -> Read` / `User -> Memberships -> Read` are informational and do **not** block deployment; the actual missing permission for the database is **Account → D1 → Edit** (the log's `D1:Edit`).
- `CLINIC_API_TOKEN` and `CLINIC_CONTACT_KEY` are also not set, so booking (`/api/requests`) stays 503 even after D1 is fixed.

### Fix (owner action)

1. Cloudflare dashboard → **My Profile → API Tokens** → edit the token used as the GitHub `CLOUDFLARE_API_TOKEN` secret (or create a dedicated token from the *Edit Cloudflare Workers* template).
2. Add the account permission **D1 → Edit** (Account scope). Keep **Workers Scripts → Edit** for `wrangler deploy` and `wrangler secret put`. Zone permissions are not needed for `workers.dev`.
3. Store the updated token as the GitHub repository secret `CLOUDFLARE_API_TOKEN` (never in a file or chat). `CLOUDFLARE_ACCOUNT_ID` stays the same.
4. Rerun **Worker deploy**. It should create/list `ravanplus-auth`, apply `worker/schema.sql`, write the real database id into the runner's `wrangler.toml`, and deploy with the `DB` binding.
5. Verify `GET /health` reports `"db":true` and `POST /session` succeeds. Then the account/case/sharing endpoints can be exercised; booking additionally needs `CLINIC_CONTACT_KEY` (and `CLINIC_API_TOKEN` for the clinic side) added as Cloudflare/GitHub secrets.

## 5. Current verified state (nothing invented)

- Live health now: `{"ok":true,"ai":false,"gateway":false,"provider":"aigameria","model":"petros-auto","rooms":8,"thinking":"off","db":false,"google":false,"booking":false,"clinic":false}`.
- `POST /chat` with Persian text currently answers HTTP 503 `{"kind":"unavailable","problem":"The AI gateway is not configured on this deployment."}`.
- `POST /chat/stream` answers HTTP 503 `text/event-stream` with `{"type":"error","kind":"unavailable","problem":"The AI gateway is not configured on this deployment."}` and `data: [DONE]`.
- All automated checks at commit `a55cfca` passed: build, GitHub Pages deploy, Worker deploy, Playwright E2E, visual shots, Noor asset-gate measurement.
- Real Persian conversations across the 8 rooms, Live Conversation, Clinical Audit and Model Evaluation remain **blocked on the Cloudflare Secret**. They have not been declared successful.
- Noor: Rocketbox is still the production avatar/fallback; MetaHuman is **not** integrated and Persian lip-sync is **not** declared complete (no physical-device spoken-audio test yet). See `docs/noor-metahuman-pipeline.md` and `docs/noor-lipsync-test-plan.md`.
