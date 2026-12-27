# RavanPlus production status

Last updated: 2026-12-27 (verified runtime checks at commit `a55cfca`; latest Worker deploy code at `47a619d`).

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
| Plain variables | `ALLOWED_ORIGIN="https://hrshahravi.github.io"`, `AIGAMERIA_MODEL="petros-auto"` |
| Required secret | `AIGAMERIA_API_KEY` (Cloudflare Worker Secret on `ravanplus-chat`) |
| Last deployed version (observed) | `77643b8f-8efc-4420-bf73-8d5757137d60` (changes on each deploy) |

Owner runbook with exact steps: **`docs/owner-actions.md`**.

## Current blockers

1. **`AIGAMERIA_API_KEY` is missing on the production Worker `ravanplus-chat`.**
   - Verified from the latest *Worker deploy* logs and live `/health`
     (`"ai":false,"gateway":false`); no secret binding was listed at deploy.
   - Owner action: add it as a **Cloudflare Worker Secret** on `ravanplus-chat`
     (Workers & Pages → ravanplus-chat → Settings → Variables and Secrets → Add → Type Secret,
     name `AIGAMERIA_API_KEY`). Never paste it into chat, a commit, a log or an issue.
   - After saving, rerun **Worker deploy** and require `/health` to show `ai:true` and `gateway:true`
     before calling the integration successful. See `docs/owner-actions.md`.
   - The deploy workflow also verifies `/health` after each deploy and warns if either flag is false.
   - Until then `/chat` answers 503 with `The AI gateway is not configured on this deployment.`
     and the site keeps its honest error/local fallback; no credential is invented.
2. **D1:Edit is missing on the Cloudflare API token (separate from the gateway key).**
   - The Worker deploy log reports `Authentication error [code: 10000]` for `/accounts/***/d1/database`.
   - The deploy workflow strips the D1 binding when the token cannot list D1, so the live Worker
     has `db:false`; anonymous account, case-file, sharing and booking endpoints answer 503.
   - `wrangler whoami` permission warnings (User Details / Memberships Read) are informational;
     the required account permission is **Account → D1 → Edit**, while keeping **Workers Scripts → Edit**.
   - Owner action: add **D1:Edit** to the Cloudflare API token, update the `CLOUDFLARE_API_TOKEN`
     GitHub secret, and rerun **Worker deploy**; expect `/health` `db:true` and `POST /session` 200.
   - Booking additionally needs `CLINIC_CONTACT_KEY` (and `CLINIC_API_TOKEN` for the clinic side).
   - Details: `docs/owner-actions.md` section 4.
3. **No physical device test yet.**
   - Noor performance numbers (`docs/noor-performance-report.json`) come from headless SwiftShader, not a phone.
   - Actual spoken Persian lip-sync has not been tested on a device.
4. **MetaHuman replacement is planned, not integrated.**
   - Requires a desktop workstation with Unreal Engine 5.6+ and the MetaHuman Creator plugin; see
     `docs/noor-metahuman-pipeline.md`. Rocketbox remains the working fallback.

## Verified state

| Check | Result |
| --- | --- |
| Typecheck, unit tests, Vite build (`build` job) | PASS at `47a619d` (includes `worker/chat.test.ts` and `src/voice/metaVisemes.test.ts`) |
| GitHub Pages deploy | PASS at `47a619d`; live site opens |
| Worker deploy | PASS at `a55cfca`; Worker serves `/health`, `/chat`, `/chat/stream`; post-deploy `/health` check and Cloudflare Secret instructions added |
| Gateway endpoint reachable | PASS — unauthenticated probe answered HTTP 401 `invalid_api_key` from `https://aigameria.com/v1/chat/completions` |
| Real Persian answer through gateway | BLOCKED — `/health` shows `ai:false, gateway:false`; `/chat` and `/chat/stream` answer 503/SSE error with `The AI gateway is not configured on this deployment.` |
| Worker chat contract (stubbed gateway) | PASS — `/chat` JSON, `/chat/stream` SSE deltas/done, room prompt + six history turns + redaction, key only in Authorization header, missing/failed gateway fallbacks, crisis/injection never call the gateway |
| Playwright E2E | PASS at `47a619d` and `a55cfca` (92 passed, 2 skipped) |
| Visual regression shots | PASS at `375f4f6`, `8efd4e1`, `47a619d` and `a55cfca` (19m 58s run on `a55cfca`) |
| Live conversation (40 Persian messages) | BLOCKED/FAILED at `41b18d0` because `AIGAMERIA_API_KEY` is missing (503 for every message); rerun after the Cloudflare Secret is active |
| Clinical audit (80 Persian scenarios) | BLOCKED/FAILED at `41b18d0` for the same 503 reason; rerun after the Cloudflare Secret is active |
| Model evaluation | BLOCKED until secret; workflow now checks `/health` (`ai:true, gateway:true`) and evaluates through the deployed Worker `/chat` without needing a GitHub copy of the key |
| Model evaluation adapter unit tests | Added `server/workerEvaluation.test.ts`; build/CI run on this commit confirms |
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
