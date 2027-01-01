# RavanPlus production status

Last updated: 2027-01-01 (D1 binding live since `b17096d`; booking status lookup and calendar export on `0af1693`; Noor master mission on `e557199`; Noor phase 2 on `e64e341`; Noor phase 3 on `419540a`; Persian TTS fix and server voice adapter on `a1dc18f`; keyless Persian female Edge voice activated in the Worker on `a43f98d`/`a9c2d1d`; TTS QA and iOS Web Audio lip-sync fix on `2dd5a1f`/`e077a5b`/`e4a211b`; temporary voice QA panel and final lip-sync QA on `4742c4b`/`f3bb0c9`/`9bbe3c0`). Production persistence report: `docs/production-persistence-report.md`. Noor master mission report: `docs/noor-master-mission-report.md`. Noor phase 2 report: `docs/noor-phase2-report.md`. Noor phase 3 report: `docs/noor-phase3-report.md`. Persian TTS report: `docs/noor-persian-tts-report.md`. TTS QA report: `docs/noor-persian-tts-qa-report.md`. Voice QA panel and final report: `docs/noor-voice-qa-final-report.md`.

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

1. **Clinic secrets and therapist portal codes are not provisioned (booking/clinic stay false).**
   - The Cloudflare D1 permission is fixed: Worker deploy at `b17096d` (job `163917527474`)
     bound `ravanplus-auth`, applied the schema and therapist directory seed, and the live Worker
     reports `db:true`.
   - `CLINIC_CONTACT_KEY` and `CLINIC_API_TOKEN` are still absent, so `/health` reports
     `booking:false, clinic:false`; `POST /api/requests`, `POST /api/requests/status` and the
     clinic list answer 503.
   - Therapist portal sign-in needs each colleague's access code provisioned with the
     *Provision therapist access code* workflow (`THERAPIST_ACCESS_CODE` secret); sharing to any
     directory colleague already works because the deploy seeds directory rows.
   - Details: `docs/owner-actions.md` section 5 and `docs/production-persistence-report.md`.
2. **No physical device test yet.**
   - Noor performance numbers (`docs/noor-performance-report.json`) come from headless SwiftShader, not a phone.
   - Actual spoken Persian lip-sync and device microphone/speaker behaviour have not been tested on a device.
3. **MetaHuman replacement is planned, not integrated.**
   - Requires a desktop workstation with Unreal Engine 5.6+ and the MetaHuman Creator plugin; see
     `docs/noor-metahuman-pipeline.md`. Rocketbox remains the working fallback.
4. **Petros has no TTS endpoint.**
   - Petros documents media content parts (`input_audio`, `image_url`, `video_url`) but no STT/TTS
     endpoint (`/v1/models` lists only `petros-auto`). Noor's server voice is therefore the keyless
     free Microsoft Edge read-aloud neural voice (`fa-IR-DilaraNeural`, Persian female) through
     Worker `/tts`; browser `SpeechRecognition` / `SpeechSynthesis` remain as fallback. An
     OpenAI-compatible or future Petros TTS can replace it through Worker variables only. See
     `docs/noor-persian-tts-report.md`.
5. **Pre-existing clinical governance observation (mitigated).**
   - The unrestricted withdrawal keyword `تند می‌زند` could screen an ordinary "heart beating
     fast" anxiety message as withdrawal. Since `b17096d` it only screens when combined with
     stop/withdrawal context (`قطع|ترک|stopped|stopping|withdraw`), with regression tests.
     Clinical sign-off remains a human review task.

## Verified state

| Check | Result |
| --- | --- |
| Typecheck, unit tests, Vite build (`build` job) | PASS at `0af1693` (job `163922514798`, 34s) and at `b17096d` (job `163917527085`) |
| GitHub Pages deploy | PASS at `b17096d` (job `163917873377`); frontend with trust center, clinic queue, pre-session matching, export/delete and booking receipt improvements deployed |
| Worker deploy | **PASS** at `b17096d` (job `163917527474`, 50s): D1 `ravanplus-auth` bound, schema and therapist directory seed applied; live `/health` reports `db:true` |
| Gateway health and discovery | PASS — live `/health` reports `ai:true, gateway:true, provider:"petros", model:"petros-auto", db:true, booking:false, clinic:false`; `/health?deep=1` reports `upstream.ok:true` (`aipetros`, 1.0.0) and `models.configuredAvailable:true`; `/models` returns `["petros-auto"]` |
| Real Petros connectivity | PASS — hosted `/health`, `/v1/models`, Persian and English chat completions, streaming SSE (43 deltas + done + `[DONE]`) verified in the Petros migration |
| Real Persian/English answers through Worker | PASS — `POST /chat` returns real Persian/English answers from `petros-auto` (details in `docs/petros-ai-integration.md`) |
| Eight-room results | PASS live — all eight room ids return HTTP 200 and `kind:"answer"` with room echo and `petros-auto` on current production Worker |
| Noor identity | PASS — local Noor identity in Persian and English; never `aipetros`; verified live through Worker |
| Streaming | PASS — `/chat/stream` and `/chat` with `stream:true` return `text/event-stream` with deltas, done and `[DONE]` |
| Academy companion | PASS — `surface:"academy"` with mode returns Petros educational answer; local crisis precheck and labelled fallback kept |
| Persistence contract (unit tests) | PASS — `worker/account.test.ts`, `worker/schema.test.ts` and `worker/booking.test.ts` (including booking status lookup): schema idempotency/constraints, profile persistence/isolation, all eight rooms, recovery, deletion, case summary versioning/failure/PII redaction, consent/guardian sharing, revocation, therapist isolation, Google merge binding |
| **Live account/session persistence** | **PASS LIVE** — production verification workflow at `0af1693` (job `163922514272`, 22/22): `/session` 200, profile save/read, conversation save/recovery, Petros case summary 200, consent share to `hatami` and revoke, account export, account deletion cleanup |
| Booking status lookup and calendar export | Code on `0af1693` — `POST /api/requests/status` (reference + mobile, returns public booking only), receipt status refresh and `.ics` download with unit tests; live endpoints still 503 until `CLINIC_CONTACT_KEY`/`CLINIC_API_TOKEN` are set |
| Voice compatibility | PASS for tests/UI — browser-only speech unchanged; voice tests pass; no physical-device test |
| Real Persian female server voice | PASS (server-side, `a9c2d1d`) — `/tts/status` reports `configured:true, provider:"edge", voice:"fa-IR-DilaraNeural"`; `POST /tts` returns real MP3 (`audio/mpeg`, 24,480 bytes for the test sentence); `/health` reports `tts:true`. Not yet heard on a physical iPhone/Android device |
| Persian TTS QA and iPhone Safari playback | PASS on iPhone Safari WebKit (`e4a211b`, `e077a5b`): real MP3 playback, decoded Web Audio analyser RMS 0.149/0.164 (lip-sync source), instant stop/no replay, app read-aloud state verified; Voice QA Chromium suite PASS; full E2E PASS at `01cc5d3`; Android Chrome real-device listening/lip-sync still manual (`docs/noor-persian-tts-qa-report.md`) |
| Temporary voice QA panel (`?qa=voice`) | Added in `4742c4b`, long sample `f3bb0c9`, chunk/panel refinements `9bbe3c0`; hidden without query; real iPhone Safari/WebKit panel tests: RMS 0.152/peak 0.188, viseme O/mouth moving, lip latency 202–205 ms (Edge ~187–200 ms leading silence) and start/end/history recorded; Chromium Voice QA PASS; Android Chrome real device and human listening/visual checks NOT TESTED (`docs/noor-voice-qa-final-report.md`) |
| Persian TTS QA commits | `2dd5a1f`, `200ec18`, `e077a5b`, `e4a211b`, `73a3014`, `01cc5d3`; Worker redeployed at `73a3014`, Pages at `01cc5d3` |
| Playwright E2E | Running/pending on `0af1693`; earlier round ran at `b17096d`; persistence locator ambiguity fixed in `f608867` |
| Visual regression shots | Running/pending on `0af1693`; passed at `79f2ea6` (job `163863427721`, 10m43s) |
| Live conversation / clinical audit / model evaluation workflows | Code migrated to Petros; long live workflows not run here |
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
