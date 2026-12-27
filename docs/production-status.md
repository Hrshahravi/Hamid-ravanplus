# RavanPlus production status

Last updated: 2026-12-25 (runtime verification at commit `47a619d`).

## Deployment URLs

| Surface | URL |
| --- | --- |
| GitHub Pages (live site) | https://hrshahravi.github.io/Hamid-ravanplus/ |
| Cloudflare Worker (chat API) | https://ravanplus-chat.hrshahravi.workers.dev |
| Worker health | https://ravanplus-chat.hrshahravi.workers.dev/health |
| FreeMilk preview | https://hamid-ravanplus-fqbz--preview.freemilk.app |
| Repository | https://github.com/Hrshahravi/Hamid-ravanplus |

## Current blockers

1. **`AIGAMERIA_API_KEY` is missing from GitHub Actions repository secrets.**
   - Verified from the latest *Worker deploy* run: the sync step logged
     `AIGAMERIA_API_KEY is not configured`, and the live `/health` answers
     `{"ok":true,"ai":false,"gateway":false,"provider":"aigameria","model":"petros-auto",…}`.
   - Owner action: GitHub → repository **Settings → Secrets and variables → Actions → New repository secret**,
     name `AIGAMERIA_API_KEY`, value from the gateway operator. Never commit it or paste it into a chat/log.
   - After adding it, run **Worker deploy** (this syncs the secret to the Worker) and then
     **Live conversation**, **Clinical audit** and **Model evaluation**.
   - Until then `/chat` answers 503 with `The AI gateway is not configured on this deployment.`
     and the site shows its honest error/local fallback; no credential is invented.
2. **Cloudflare D1:Edit is missing on the Cloudflare API token.**
   - The Worker deploy log reports `Authentication error [code: 10000]` for `/d1/database`, so the D1
     binding is left out (`db:false`) and anonymous account, case-file, sharing and booking endpoints answer 503.
   - Owner action: grant **D1:Edit** to the Cloudflare API token, update the `CLOUDFLARE_API_TOKEN` GitHub secret,
     and rerun **Worker deploy**.
3. **No physical device test yet.**
   - Noor performance numbers (`docs/noor-performance-report.json`) come from headless SwiftShader, not a phone.
4. **MetaHuman replacement is planned, not integrated.**
   - Requires a desktop workstation with Unreal Engine 5.6+ and the MetaHuman Creator plugin; see
     `docs/noor-metahuman-pipeline.md`. Rocketbox remains the working fallback.

## Verified state

| Check | Result |
| --- | --- |
| Typecheck, unit tests, Vite build (`build` job) | PASS at `47a619d` (includes `worker/chat.test.ts` and `src/voice/metaVisemes.test.ts`) |
| GitHub Pages deploy | PASS at `47a619d`; live site opens |
| Worker deploy | PASS at `47a619d`; Worker serves `/health`, `/chat`, `/chat/stream`; missing-key warning and job summary emitted |
| Gateway endpoint reachable | PASS — unauthenticated probe answered HTTP 401 `invalid_api_key` from `https://aigameria.com/v1/chat/completions` |
| Real Persian answer through gateway | BLOCKED — `/health` shows `ai:false`; `/chat` and `/chat/stream` correctly answer 503/SSE error |
| Worker chat contract (stubbed gateway) | PASS at `47a619d` — `/chat` JSON, `/chat/stream` SSE deltas/done, room prompt + six history turns + redaction, key only in Authorization header, missing/failed gateway fallbacks, crisis/injection never call the gateway |
| Playwright E2E | PASS at `47a619d` (after waiting for the submitted draft to commit before Enter; 92 passed, 2 skipped) |
| Visual regression shots | PASS at `375f4f6` and `8efd4e1`; rerun on `47a619d` with identical app code |
| Live conversation (40 Persian messages) | FAILED at `41b18d0` only because `AIGAMERIA_API_KEY` is missing (503 for every message); rerun after the secret exists |
| Clinical audit (80 Persian scenarios) | FAILED at `41b18d0` for the same 503 reason; rerun after the secret exists |
| Model evaluation | Needs `AIGAMERIA_API_KEY`; workflow ready |
| Noor asset gate baseline | PASS (measurement workflow); Rocketbox HD/Lite measured at `8efd4e1` (mesh/material-only part detection), MetaHuman gates enforced when `public/models/noor-metahuman*.glb` exists |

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
