# RavanPlus production status

Last updated: 2026-12-31 (persistence hardening on code commit `79f2ea6`; Petros migration on `846395a`). Production persistence report: `docs/production-persistence-report.md`.

## Deployment URLs

| Surface | URL |
| --- | --- |
| GitHub Pages (live site) | https://hrshahravi.github.io/Hamid-ravanplus/ |
| Cloudflare Worker (chat API) | https://ravanplus-chat.hrshahravi.workers.dev |
| Worker health | https://ravanplus-chat.hrshahravi.workers.dev/health |
| FreeMilk preview | https://hamid-ravanplus-fqbz--preview.freemilk.app |
| Repository | https://github.com/Hrshahravi/Hamid-ravanplus |

## Production Worker identity

| Item | Value |
| --- | --- |
| Worker name | **`ravanplus-chat`** |
| Cloudflare environment | default/production (top-level `wrangler.toml`; no `[env.*]` sections) |
| URL | `https://ravanplus-chat.hrshahravi.workers.dev` |
| Health | `https://ravanplus-chat.hrshahravi.workers.dev/health` |
| Compatibility date | `2026-12-01` (`workers_dev = true`) |
| Plain variables | `ALLOWED_ORIGIN="https://hrshahravi.github.io"`, `PETROS_MODEL="petros-auto"`, `PETROS_BASE_URL="https://aipetros.xyz/v1"` |
| Key requirement | none — Petros AI API is open by default; optional `PETROS_API_KEY` Cloudflare Worker Secret (strict-mode deployments only) |
| Gateway endpoints | `POST /chat` (JSON or SSE when `stream:true`), `POST /chat/stream`, `GET /health`, `GET /health?deep=1`, `GET /models` |
| Last deployed version (observed) | changes on each deploy; live health verified at `846395a` |

Owner runbook with exact steps: **`docs/owner-actions.md`**.

## Current blockers

1. **D1:Edit is missing on the Cloudflare API token.**
   - The Worker deploy log reports `Authentication error [code: 10000]` for `/accounts/***/d1/database`.
   - Since `aca71f4`, the deploy workflow **fails clearly before uploading** with a `D1 permission
     missing` annotation and job summary and never removes the `DB` binding from `wrangler.toml`.
     The last successfully deployed Worker therefore still has no `DB` binding: `db:false`, and
     `/session`, `/me/profile`, `/me/conversations`, `/me/case`, `/me/shares`, `/therapist/*` and
     `/api/requests` answer 503.
   - `wrangler whoami` permission warnings (User Details / Memberships Read) are informational;
     the required account permission is **Account → D1 → Edit**, while keeping **Workers Scripts → Edit**.
   - Owner action: add **D1:Edit** to the Cloudflare API token, update the `CLOUDFLARE_API_TOKEN`
     GitHub secret, and rerun **Worker deploy**. The workflow creates or reuses `ravanplus-auth`,
     writes its id into `wrangler.toml`, applies `worker/schema.sql` and the therapist directory
     seed, deploys with the `DB` binding, and requires `/health` `db:true` and `POST /session` 200
     before the job succeeds.
   - Booking additionally needs `CLINIC_CONTACT_KEY` (and `CLINIC_API_TOKEN` for the clinic side).
   - Therapist portal sign-in needs each colleague's access code provisioned with the
     *Provision therapist access code* workflow (`THERAPIST_ACCESS_CODE` secret); sharing to any
     directory colleague works once D1 is live because the deploy seeds directory rows.
   - Details: `docs/owner-actions.md` section 5 and `docs/production-persistence-report.md`.
2. **No physical device test yet.**
   - Noor performance numbers (`docs/noor-performance-report.json`) come from headless SwiftShader, not a phone.
   - Actual spoken Persian lip-sync and device microphone/speaker behaviour have not been tested on a device.
3. **MetaHuman replacement is planned, not integrated.**
   - Requires a desktop workstation with Unreal Engine 5.6+ and the MetaHuman Creator plugin; see
     `docs/noor-metahuman-pipeline.md`. Rocketbox remains the working fallback.
4. **Petros multimodal audio/image input is not integrated.**
   - Petros documents media content parts (`input_audio`, `image_url`, `video_url`) but no STT/TTS
     endpoint; Noor voice remains browser `SpeechRecognition` / `SpeechSynthesis`.
5. **Pre-existing clinical governance observation.**
   - The Persian withdrawal keyword `تند می‌زند` can screen an ordinary "heart beating fast" anxiety
     message as withdrawal; this rule predates the Petros migration and was left unchanged.

## Verified state

| Check | Result |
| --- | --- |
| Typecheck, unit tests, Vite build (`build` job) | PASS at `79f2ea6` (job `163861842949`, 304 tests passed) |
| GitHub Pages deploy | PASS at `79f2ea6` (job `163862169223`); frontend profile panel and persistence UI deployed |
| Worker deploy | **BLOCKED by D1:Edit** at `79f2ea6` (job `163861842225`): token cannot list D1 (`Authentication error [code: 10000]`); workflow now fails clearly, keeps the DB binding and does not upload a Worker without DB. Live Worker remains previous version with `db:false`. |
| Gateway health and discovery | PASS — live `/health` reports `ai:true, gateway:true, provider:"petros", model:"petros-auto", db:false`; `/health?deep=1` reports `upstream.ok:true` (`aipetros`, 1.0.0) and `models.configuredAvailable:true`; `/models` returns `["petros-auto"]` |
| Real Petros connectivity | PASS — hosted `/health`, `/v1/models`, Persian and English chat completions, streaming SSE (43 deltas + done + `[DONE]`) verified in the Petros migration |
| Real Persian/English answers through Worker | PASS — `POST /chat` returns real Persian/English answers from `petros-auto` (details in `docs/petros-ai-integration.md`) |
| Eight-room results | PASS live — all eight room ids return HTTP 200 and `kind:"answer"` with room echo and `petros-auto` on current production Worker |
| Noor identity | PASS — local Noor identity in Persian and English; never `aipetros`; verified live through Worker |
| Streaming | PASS — `/chat/stream` and `/chat` with `stream:true` return `text/event-stream` with deltas, done and `[DONE]` |
| Academy companion | PASS — `surface:"academy"` with mode returns Petros educational answer; local crisis precheck and labelled fallback kept |
| Persistence contract (unit tests) | PASS at `79f2ea6` — `worker/account.test.ts` and `worker/schema.test.ts`: schema idempotency/constraints, profile persistence/isolation, all eight rooms, recovery, deletion, case summary versioning/failure/PII redaction, consent/guardian sharing, revocation, therapist isolation, Google merge binding |
| **Live account/session persistence** | **BLOCKED** — production `db:false`; live `POST /session`, `GET /me/profile`, `GET /me/conversations` answer HTTP 503 `The account database is not configured on this deployment.` |
| Voice compatibility | PASS for tests/UI — browser-only speech unchanged; voice tests pass; no physical-device test |
| Playwright E2E | FAILED at `79f2ea6` only on one strict-mode locator in new `e2e/persistence.spec.ts` (97 passed, 2 skipped); product behaviour passed, locator fixed in following test-only commit |
| Visual regression shots | PASS at `79f2ea6` (job `163863427721`, 10m43s); no clinic/3D/avatar visual code changed |
| Live conversation / clinical audit / model evaluation workflows | Code migrated to Petros; long live workflows not run here; run after D1 fix if persistence is needed |
| Noor asset gate baseline | PASS (measurement workflow); Rocketbox HD/Lite measured at `8efd4e1` and `a55cfca` (mesh/material-only part detection), MetaHuman gates enforced when `public/models/noor-metahuman*.glb` exists |

## Noor asset status

- Production avatar: Rocketbox `Business_Female_01` (fallback and current live asset).
- Investigation and recommendation: `docs/noor-photorealism-investigation.md`.
- MetaHuman feasibility and pipeline: `docs/noor-metahuman-pipeline.md`.
- Asset gate: `scripts/noor/assetGate.mjs` and workflow `.github/workflows/noor-asset-gate.yml`.
  - Baseline measured by the workflow: HD GLB is 8,966 triangles / 6,119 vertices /
    80 joints / 7 KTX2 textures at 2048×2048; the file names 57 morph targets (ARKit 52/52,
    Persian visemes 5/15) and 3 materials (`f014_body`, `f014_head`, `f014_opacity`, with
    `KHR_materials_specular`). It fails the replacement gates on triangle budget, no separate hair
    mesh and only 5/15 Persian visemes; Lite also fails the 2048 texture gate (all 1024×1024).
  - The gate detects separate eye/mouth/hair/lash/brow parts from **mesh and material names only**
    (not bone names), so a MetaHuman candidate must export those as explicitly named meshes/materials.
    This was corrected after the first baseline run counted eye and mouth bone names as separate meshes;
    the Rocketbox baseline therefore correctly fails the separate-parts gates.
    The Rocketbox GLB file contains 57 named morph targets (ARKit 52/52, visemes 5/15) while the app
    runtime keeps 31 of them; the candidate gate requires the full 15 visemes and runtime coverage must
    be verified after conversion.
- MetaHuman is **not** integrated until a real candidate GLB is created, converted, loaded, measured and visually reviewed.
  Creating it needs a desktop workstation with Unreal Engine 5.6+ and the MetaHuman Creator plugin;
  the candidate path is `public/models/noor-metahuman*.glb`, where the gate enforces automatically.
- Prepared for MetaHuman lip-sync without touching Rocketbox: `src/voice/metaVisemes.ts` (15 canonical
  viseme names, Persian letter map, 5-vowel fallback, morph-dictionary capability lookup) with unit
  tests. It is not wired into the avatar until a candidate exposes those shapes.
- Persian speech/lip-sync protocol and current limitation (no physical-device spoken-audio test yet):
  `docs/noor-lipsync-test-plan.md`.

## Keeping this file current

Update this file whenever a blocker clears, a deployment changes, or a test run produces a verified result.
Never write a secret value here.
