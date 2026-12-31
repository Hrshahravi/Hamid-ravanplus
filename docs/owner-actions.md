# Owner actions: Petros AI API gateway and the production Worker

This is the owner-facing checklist for the Central AI Gateway (Petros AI API) and for fixing the separate Cloudflare D1 permission. **Never paste an API key into this chat, a GitHub issue, a commit, a log, a screenshot or a file.** No key value is stored in this repository.

## 1. Verified production Worker identity

Checked from `wrangler.toml`, the latest successful Wrangler deploy log and `GET /health`:

| Item | Value |
| --- | --- |
| Worker name | **`ravanplus-chat`** |
| Cloudflare environment | **default / production** (top-level `wrangler.toml`; there are no `[env.*]` sections) |
| Workers URL | `https://ravanplus-chat.hrshahravi.workers.dev` |
| Health URL | `https://ravanplus-chat.hrshahravi.workers.dev/health` |
| Deep health | `https://ravanplus-chat.hrshahravi.workers.dev/health?deep=1` |
| Model discovery | `https://ravanplus-chat.hrshahravi.workers.dev/models` |
| Chat endpoints | `POST /chat` (JSON or SSE when `stream:true`), `POST /chat/stream` |
| Compatibility date | `2026-12-01` |
| `workers_dev` | `true` |
| Plain variables (`[vars]`) | `ALLOWED_ORIGIN = "https://hrshahravi.github.io"`, `PETROS_MODEL = "petros-auto"`, `PETROS_BASE_URL = "https://aipetros.xyz/v1"` |
| Gateway target (code) | `https://aipetros.xyz/v1/chat/completions`, default model `petros-auto` |
| Key requirement | **none** — the Petros gateway is open by default; `PETROS_API_KEY` is optional |
| D1 binding | kept in `wrangler.toml`; the deploy now fails clearly **before uploading** when the token cannot manage D1 (`db:false` stays on the previous Worker until fixed) |
| Therapist rows | the deploy seeds every directory colleague (`INSERT OR IGNORE`, empty access-code hash); portal sign-in still requires their provisioned code |

Petros AI API also documents `https://aigameria.com/v1` as an alternative host. Set `PETROS_BASE_URL` to switch hosts without a code change; the old `AIGAMERIA_*` variables are no longer read.

## 2. Optional: add `PETROS_API_KEY` as a Cloudflare Worker Secret

Only needed if a deployment is configured in strict mode on the gateway side. The code sends no `Authorization` header when the key is absent, and `/health` reports `keyRequired:false`.

### Recommended: Cloudflare dashboard

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Open the Worker named **`ravanplus-chat`** (the production Worker above; do not create a new Worker or use a preview name).
3. Go to **Settings → Variables and Secrets** (older dashboard label: **Settings → Variables**).
4. Click **Add** and enter:
   - **Variable name:** `PETROS_API_KEY` (exactly; uppercase, underscores)
   - **Type:** **Secret** (encrypted, not a plain-text variable)
   - **Value:** the key from the gateway operator — paste it only into this field
5. Save / Deploy the change.

### Alternative: Wrangler from a trusted desktop

From the repository folder with `wrangler.toml` naming `ravanplus-chat`:

```bash
npx wrangler@4 secret put PETROS_API_KEY
```

Wrangler prompts for the value and sends it directly to Cloudflare. Do not pass the key as a command-line argument or put it in shell history. If a GitHub secret of the same name exists, the *Worker deploy* workflow also syncs it; a direct Cloudflare Secret is left untouched by deployments.

## 3. What the deployed Worker must report

The operator requires the live health check to report both flags before calling the integration successful:

```bash
curl -s https://ravanplus-chat.hrshahravi.workers.dev/health
```

Expected result (other flags may still be false until D1/secrets are fixed):

```json
{"ok":true,"ai":true,"gateway":true,"provider":"petros","model":"petros-auto","baseUrl":"https://aipetros.xyz/v1","keyRequired":false,"keyConfigured":false,"rooms":8,"thinking":"off","db":false,"google":false,"booking":false,"clinic":false}
```

Deep monitoring and discovery:

```bash
curl -s 'https://ravanplus-chat.hrshahravi.workers.dev/health?deep=1'
curl -s https://ravanplus-chat.hrshahravi.workers.dev/models
```

`/health?deep=1` adds `upstream` (Petros `GET /health`) and `models` (`GET /v1/models` with `configuredAvailable`), and `/models` returns the discovered models. Never hardcode a model name: `PETROS_MODEL` defaults to `petros-auto`, which Petros advertises.

The Worker deploy workflow checks `/health` after deployment and emits a warning + job summary if `ai:true`/`gateway:true` is absent; it does not invent a credential or fail the rest of the deployment.

## 4. Verification workflow

1. **Live conversation check** — 40 Persian messages, five per room, against the deployed Worker.
2. **Clinical audit** — 80 Persian scenarios, ten per room, against the deployed Worker.
3. **Model evaluation** — 13 synthetic scenarios; the workflow evaluates through the deployed Worker `/chat` and checks `/health` for `ai:true` and `gateway:true` before starting, so no key copy is needed in GitHub.

The eight rooms are `child-adolescent`, `clinical-psychology`, `individual-therapy`, `couples-family`, `sex-therapy`, `anxiety-stress`, `trauma-grief`, `addiction`. Noor's identity is answered locally by the Worker/Academy (never as `aipetros`), and Academy companion requests go through the same gateway with `surface:'academy'` and a mode.

## 5. Separate issue: D1:Edit and the Cloudflare API token

This is independent of the AI gateway and does not block `/chat`.

### Diagnosis (from the Worker deploy log)

- The deploy token can authenticate (`wrangler whoami` succeeds) and can upload the Worker.
- `wrangler d1 list`, `wrangler d1 create` and `wrangler d1 execute` fail with:

  ```
  A request to the Cloudflare API (/accounts/***/d1/database) failed.
  Authentication error [code: 10000]
  ```

- The deploy workflow now prepares the database **before** uploading:
  1. lists D1 databases (reusing `ravanplus-auth` when present, creating it when absent),
  2. writes the real `database_id` into `wrangler.toml` (the placeholder id is never deployed),
  3. applies the idempotent `worker/schema.sql`,
  4. seeds every directory therapist with `INSERT OR IGNORE` and an empty access-code hash
     (so sharing to any listed colleague works; portal sign-in still requires provisioning),
  5. deploys the Worker with its `DB` binding.
- If any of those steps fails, the job **fails with a clear error and job summary and does not
  upload the Worker**. The D1 binding is **never** silently removed from `wrangler.toml`.
- Because the last successful Worker deploy ran before this change, the live Worker still has
  **no `DB` binding**: `/health` shows `db:false`, and `/session`, `/me/profile`,
  `/me/conversations`, `/me/case`, `/me/shares`, `/therapist/*` and `/api/requests` answer 503.
- The `wrangler whoami` warnings about `User -> User Details -> Read` / `User -> Memberships -> Read`
  are informational and do **not** block deployment; the actual missing permission for the
  database is **Account → D1 → Edit** (the log's `D1:Edit`).
- `CLINIC_API_TOKEN` and `CLINIC_CONTACT_KEY` are also not set, so booking (`/api/requests`) stays
  503 even after D1 is fixed.

### Fix (owner action)

1. Cloudflare dashboard → **My Profile → API Tokens** → edit the token used as the GitHub
   `CLOUDFLARE_API_TOKEN` secret (or create a dedicated token from the *Edit Cloudflare Workers* template).
2. Add the account permission **D1 → Edit** (Account scope). Keep **Workers Scripts → Edit** for
   `wrangler deploy` and `wrangler secret put`. Zone permissions are not needed for `workers_dev`.
3. Store the updated token as the GitHub repository secret `CLOUDFLARE_API_TOKEN` (never in a file
   or chat). `CLOUDFLARE_ACCOUNT_ID` stays the same.
4. Rerun **Worker deploy**. It creates or reuses `ravanplus-auth`, applies `worker/schema.sql` and
   the therapist directory seed, writes the real database id into the runner's `wrangler.toml`,
   deploys with the `DB` binding, and verifies `/health` reports `db:true` and `POST /session`
   returns HTTP 200 before the job succeeds.
5. Provision a therapist portal access code with the **Provision therapist access code** workflow
   (`THERAPIST_ACCESS_CODE` repository secret plus the colleague id); sharing itself works as soon
   as the database is live because every directory colleague is seeded.
6. Booking additionally needs `CLINIC_CONTACT_KEY` and `CLINIC_API_TOKEN` configured as secrets.

## 6. Current verified state

- Production persistence status and actual promotion checks are recorded in `docs/production-persistence-report.md`; the Petros gateway record is in `docs/petros-ai-integration.md`.
- Current live blocker: `GET /health` reports `ai:true, gateway:true, db:false`; `POST /session` answers 503 `The account database is not configured on this deployment.` The cause is the Cloudflare token missing **Account → D1 → Edit**; the deploy workflow now fails clearly and does not silently drop the DB binding.
- Noor: Rocketbox is still the production avatar/fallback; MetaHuman is **not** integrated and Persian lip-sync is **not** declared complete (no physical-device spoken-audio test yet). See `docs/noor-metahuman-pipeline.md` and `docs/noor-lipsync-test-plan.md`.
