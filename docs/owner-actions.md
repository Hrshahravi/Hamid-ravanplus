# Owner actions: Petros AI API gateway and the production Worker

This is the owner-facing checklist for the Central AI Gateway (Petros AI API) and for the Cloudflare D1 permission (now fixed: live `/health` reports `db:true`). **Never paste an API key into this chat, a GitHub issue, a commit, a log, a screenshot or a file.** No key value is stored in this repository.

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
| D1 binding | **live**: Worker deploy at `b17096d` (job `163917527474`) bound `ravanplus-auth` and applied the schema; live `/health` reports `db:true`. The deploy workflow still fails clearly before uploading if D1 permission is ever lost and never removes the binding |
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

Expected result (other flags may still be false until their secrets are set):

```json
{"ok":true,"ai":true,"gateway":true,"provider":"petros","model":"petros-auto","baseUrl":"https://aipetros.xyz/v1","keyRequired":false,"keyConfigured":false,"rooms":8,"thinking":"off","db":true,"google":false,"booking":false,"clinic":false}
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

## 5. D1 permission (since fixed — kept as reference)

This was independent of the AI gateway and did not block `/chat`. **Status 2026-12-31: fixed and live.**

### What was wrong (historical)

- The deploy token could authenticate (`wrangler whoami` succeeded) and upload the Worker, but
  `wrangler d1 list`, `wrangler d1 create` and `wrangler d1 execute` failed with:

  ```
  A request to the Cloudflare API (/accounts/***/d1/database) failed.
  Authentication error [code: 10000]
  ```

- The deploy workflow prepares the database **before** uploading:
  1. lists D1 databases (reusing `ravanplus-auth` when present, creating it when absent),
  2. writes the real `database_id` into `wrangler.toml` (the placeholder id is never deployed),
  3. applies the idempotent `worker/schema.sql`,
  4. seeds every directory therapist with `INSERT OR IGNORE` and an empty access-code hash
     (so sharing to any listed colleague works; portal sign-in still requires provisioning),
  5. deploys the Worker with its `DB` binding.
- If any of those steps fails, the job **fails with a clear error and job summary and does not
  upload the Worker**. The D1 binding is **never** silently removed from `wrangler.toml`.
- After **Account → D1 → Edit** was added to the token, the Worker deploy at `b17096d`
  (job `163917527474`) succeeded, `ravanplus-auth` was bound, the schema and seed were applied,
  and live `/health` reports `db:true`. The deploy step now polls `/health` for
  `ai:true`, `gateway:true`, `db:true` and requires `POST /session` 200 before passing.

### Remaining owner actions

1. Provision a therapist portal access code with the **Provision therapist access code** workflow
   (`THERAPIST_ACCESS_CODE` repository secret plus the colleague id); sharing itself works now
   because every directory colleague is seeded.
2. Booking additionally needs `CLINIC_CONTACT_KEY` and `CLINIC_API_TOKEN` configured as secrets
   (until then `booking:false, clinic:false` and `/api/requests*` answer 503).
3. Payment/refund and video-call providers are not integrated; those remain owner decisions and
   external credentials.
4. Optional Google sign-in for keeping history across devices needs a Google Cloud OAuth Web
   client: add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as GitHub repository secrets
   (authorized redirect URI `https://ravanplus-chat.hrshahravi.workers.dev/auth/google/callback`,
   authorized JavaScript origin `https://hrshahravi.github.io`). The Worker deploy workflow copies
   them to Worker secrets automatically; until then the Google pill in the app explains that
   sign-in is not switched on yet. The Worker code side is complete: PKCE (S256), state cookie,
   verified Google e-mail check, one-time hashed merge token, session rotation on sign-in and on
   merge, `/auth/status` and `/auth/logout`; `docs/google-auth-setup.md` has the full setup.
   Real end-to-end Google sign-in has **not** been executed against Google yet because the two
   secrets are absent.

## 6. Current verified state

- Production persistence status and actual promotion checks are recorded in `docs/production-persistence-report.md`; the Petros gateway record is in `docs/petros-ai-integration.md`.
- Current live state: `GET /health` reports `ai:true, gateway:true, db:true, booking:false, clinic:false`; the production verification workflow at `0af1693` (job `163922514272`) passed **22/22** including `/session`, profile, conversation save/recovery, Petros case summary, consent share/revoke, account export and account deletion cleanup.
- Remaining live blockers are the clinic secrets (`CLINIC_CONTACT_KEY`, `CLINIC_API_TOKEN`) and the therapist portal access code (`THERAPIST_ACCESS_CODE`), not D1.
- Noor currently renders as a CC0 HumanForge digital-woman hologram (Rocketbox and the previous
  Grab3D GLB remain as fallbacks), with one-tap microphone permission, ARKit-mapped Persian
  lip-sync and the latest verification report in `docs/noor-polish-and-google-login-report.md`.
  Physical-device spoken-audio/visual inspection is still tracked separately in
  `docs/noor-lipsync-test-plan.md`.
- Final production audit (security, functional QA, Persian language, Google status and test
  results) is recorded in `docs/production-readiness-audit.md`.
