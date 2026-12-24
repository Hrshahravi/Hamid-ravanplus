# RavanPlus — premium Noor: final report

## Visual remediation (latest pass)

The first premium Noor pass shipped inside a flat beige `ClinicRoom` box with
uniform roughness, a squeezed 1.12 m figure, no shadows/IBL and a low-resolution
capture; the screenshots read as a showroom mannequin rather than a clinic
companion. The diagnosis, candidate-asset evaluation (Renderpeople, HumanForge /
MakeHuman CC0, Ready Player Me, MetaHuman, Blender Studio Rain vs Rocketbox MIT)
and the rebuilt architecture are recorded in
`docs/noor-visual-upgrade.md`.

What changed in this pass:
- `src/three/consult/ClinicStage.tsx` replaces the beige box with a real clinic
  room built from the shared finishes: window with sky view, curtains and
  marble sill; floating walnut shelf with books and greenery; walnut slat wall,
  framed artwork, walnut console with lit lamp and vase; floor lamp, plant,
  parquet floor, rug and contact shadows. Static geometry is merged per
  material and leaves are instanced to keep mobile draw calls low.
- `ConsultantAvatar.tsx`: 1.70 m real scale, framing presets (bust / waist /
  full / face via `?noor=face` and `?noor=full`), studio IBL on high, ACES tone
  mapping, ambient/hemisphere + warm key lighting with painted lamp glows and
  baked contact shadows (no expensive shadow maps/MSAA on balanced/low), a
  mobile-safe DPR profile, and natural blinking, saccades, breathing,
  head/neck, shoulder/arm/hand motion while keeping the existing real ARKit +
  Persian viseme lip-sync.
- `psychologist.ts`: premium physical materials are converted to lighter
  standard shaders with per-material PBR values (matte wool suit, controlled
  skin sheen with stronger normal maps, matte alpha-cut hair), only the 29
  morph shapes the app drives are kept at runtime (from 57), and the arms get
  a relaxed forearm bend. The Grab3D fallback is unchanged.
- `RoomsScene.tsx` / `characters.tsx`: closer, tighter room cameras and fov;
  Noor now breathes, blinks and smiles through her real morph targets in all
  eight rooms.
- Acceptance capture: `e2e/chat-visual.spec.ts` at 2x device scale waits for
  HD and captures face close-up, full body, chat and consultation on phone and
  desktop; `e2e/visual-review.spec.ts` captures all eight rooms on phone and
  desktop. Final pictures are `visual-review-ci/noor-v2-*.png`.

The Rocketbox MIT rig remains the shipped character in this pass and is
documented as a temporary base, with the exact MetaHuman/HumanForge replacement
path and contract described in `docs/noor-visual-upgrade.md`. The previous live
version is recoverable from commit `dcb7d96` (and earlier tags in git history).

## Result

The shared psychologist **Noor / نور** is now the **Microsoft Rocketbox
Business_Female_01** rig, built for the browser and rendered in real time with
Three.js / React Three Fiber / WebGL on mobile. One identity is used in the
companion chat, the consultation page and all eight clinic rooms through the
same `ConsultantAvatar` implementation; Gemma 4, the `/chat` contract, room
specialties, Persian UI, therapist profiles/portraits and session/privacy
behaviour are unchanged. The previous CC0 Grab3D avatar remains bundled as the
fallback and is only loaded if the premium GLB cannot be read.

## Exact source and license

- Model: **Microsoft Rocketbox — Business_Female_01**.
- Repository: https://github.com/microsoft/Microsoft-Rocketbox
- FBX (2,190,000 bytes):
  https://github.com/microsoft/Microsoft-Rocketbox/blob/master/Assets/Avatars/Professions/Business_Female_01/Export/Business_Female_01_facial.fbx
- Textures: `Assets/Avatars/Professions/Business_Female_01/Textures/f014_*.tga`
  (seven 2048 px maps: diffuse/normal/specular/gloss/opacity/etc.).
- License: **MIT** —
  https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE
  (commercial use, modification and redistribution permitted with the licence
  notice).
- It is a hand-authored, realistic adult female Rocketbox character in a black
  tailored business suit; not an AI-generated or generic placeholder, and not
  a MetaHuman scan. Source metadata is preserved as GLB `extras` by the build
  script.

## Delivered assets and sizes

| File | Bytes | Maps / use |
| --- | ---: | --- |
| `public/models/ravanplus-noor-lite.glb` | **1,055,412** | 1024 KTX2; loads first on every device (< 15 MB initial budget) |
| `public/models/ravanplus-noor-hd.glb` | **3,362,044** | 2048 KTX2; progressive upgrade on balanced/high devices |
| `public/models/ravanplus-clinician.glb` | **13,013,836** | Previous CC0 Grab3D woman; fallback only |

- Both premium GLBs: **80 joints** (body, facial and finger bones), **4,822
  vertices**, **8,966 polygons**, one mesh with three material primitives
  (`f014_body`, `f014_head`, `f014_opacity`), **7 KTX2 textures**, **57 real
  morph targets** per primitive (52 ARKit `AK_*` + five Persian visemes
  `AA_VI_10_aa` … `AA_VI_14_U`), no animation clips. Extensions:
  `EXT_meshopt_compression`, `KHR_mesh_quantization`, `KHR_texture_basisu`,
  `KHR_materials_specular`.
- Independent inspection: `docs/premium-avatar-audit.json` (FBX audit) and
  `docs/premium-avatar-build-report.json` (build bounds/shapes), plus
  `src/three/avatar/psychologistAsset.test.ts`, which checks the binary files.

## Asset pipeline

- `scripts/auditPremiumAvatar.py` + `.github/workflows/premium-avatar-audit.yml`
  download Rocketbox and audit the FBX with Blender **4.5.18**.
- `scripts/buildPremiumAvatar.py` +
  `.github/workflows/premium-avatar-build.yml`:
  1. import `Business_Female_01_facial.fbx` in Blender 4.5.18 (official Linux
     build), map the FBX texture paths to the downloaded TGA maps, clear the
     actions, keep `Basis`, 52 `AK_*` shapes and five `AA_VI_*` visemes;
  2. set PBR materials (metallic 0, roughness 0.58 body/head, 0.48
     opacity, CLIP opacity for hair/eyelashes, double-sided off);
  3. normalize bounds to 1.70 m, centred with feet at 0, and export the raw
     GLB (35,443,592 bytes);
  4. compress with KTX-Software **4.4.2** (`etc1s`) and
     `@gltf-transform/cli@4.5.0`: `resize` to 1024 px for lite, `etc1s` to
     KTX2/Basis, and `meshopt` for geometry.
- No paid APIs or desktop runtime are needed to use the result; the generated
  GLBs are committed so the app only downloads them.

## Integration

- `src/three/avatar/psychologist.ts`: one shared loader for lite/HD/fallback
  using `MeshoptDecoder` and `KTX2Loader` (`public/basis/`), progressive HD
  upgrade (`subscribePsychologistUpgrade`), per-asset reference-counted GPU
  disposal and clone skeleton disposal; React Three Fiber aliases for Rocketbox
  bone names; arms relaxed for the resting A-pose.
- `src/three/consult/ConsultantAvatar.tsx`: drives Noor's **real morph
  targets** for blink (`AK_09`/`AK_10`), eye gaze (`AK_11`–`AK_18`), brows,
  cheeks, eyes, pressed lips, smile (`AK_44`/`AK_45`), jaw (`AK_25`) and the
  five Persian visemes, with subtle head/neck motion. The premium path uses no
  procedural vertex deformation; only the fallback path builds
  `mouthOpen`/`smile`/`blink` head targets. `data-avatar-ready` reports
  readiness and `window.__RAVANPLUS_NOOR__` exposes level/bounds metrics for
  automated checks.
- `src/three/rooms/characters.tsx`, `interiors.tsx` and `childRoom.tsx`: the
  `therapist` in all eight rooms uses the same Noor asset, seated on the room's
  own chair/desk with Rocketbox sitting rotations and scaled by its measured
  height; the other room people keep their own rigs. In the assessment room the
  desk monitor was moved aside so the psychologist is visible from the doorway.
- `src/three/doctor/DoctorHologram.tsx`: unchanged wrapper test ids
  (`doctor-hologram`, `doctor-hologram-state`, `doctor-hologram-fallback`).
- `src/three/QualitySync.tsx`: `QualityWatcher` + `RenderScaleSync` measure
  2-second FPS windows and adapt the live canvas pixel ratio using the existing
  low/balanced/high presets with hysteresis. `src/three/rooms/RoomsExperience.tsx`
  and `RoomsScene.tsx` pass the live profile through.
- Chat delay: the initial GLB load stays delayed 1.2 s after first paint so the
  composer and an in-flight answer are not blocked.
- `public/noor-viewer.html`: debug viewer for the premium GLB (80 bones, 171
  morph dictionary entries, 7 KTX2 images, no clips).

## Performance and adaptive quality

Automated measurement (`.github/workflows/noor-performance.yml`,
`scripts/measureNoorPerformance.mjs`) ran in **GitHub Actions headless Chromium
with software WebGL (SwiftShader)**, not on physical devices. Latest report:
`docs/noor-performance-report.json` (measured 2026-12-24, after the visual and
performance remediation).

| Page | Viewport | FPS (SwiftShader) | Avg / p95 frame ms | Avatar level |
| --- | --- | ---: | --- | --- |
| Chat | 390×844 | **41.2** | 24.5 / 33.4 | hd (progressive lite→hd) |
| Chat | 1280×800 | **31.6** | 32.1 / 33.4 | hd |
| Consultation | 390×844 | **36.4** | 27.7 / 50 | hd |

JS heap: 87–93 MB used; no page errors. The 30 FPS mid-range target is met in
the software renderer on all three pages after merging the stage geometry,
dropping MSAA/shadow maps on balanced/low, using standard shaders and pruning
unused morph targets. The 45–60 FPS flagship target was not measured on
physical hardware.

## Checks and deployment

Commits for this mission on `main`, pushed to `personal` (`Hrshahravi`):
`10d27b8` build pipeline, `5aef916` texture paths, `9ce7266` built GLBs,
`961bb04` premium driving/progressive loader/adaptive quality, `89dc1cb` and
`1a16b9b` type fixes, `1dd47cf` docs, `dff9e46`/`04787fc` seating/scale fixes,
`1befdda` FPS probe, `d08a625` FPS report, `6ec2f26`/`dcb7d96` premium build
and docs (recoverable previous live version), `c9a1718` clinic stage and
materials/motion rebuild, `4eb8ba0`/`11587c7` pooling/shelf refinement and
evaluation docs, `324bf7b` stage detail pass, `ec1cffb` acceptance capture and
report, `53ba32e`/`871a7dc`/`5ff7524`/`268ce5e` frame-rate optimisation
(measured at 41.2 / 31.6 / 36.4 FPS SwiftShader), plus the workflow-generated
`docs/noor-performance-report.json` commit `26a9569`. The commit that adds the
final `noor-v2-*` screenshots and this report update is the last docs commit in
`git log`.

Checks on the final visual code commit `268ce5e`:
- **build** (TypeScript + unit tests + Vite build): passed.
- **e2e** (Playwright): passed.
- **shots** (chat visual, 2x phone/desktop face/full/consult): passed.
- **measure** (headless FPS probe): passed; report updated in `26a9569`.
- **deploy** (GitHub Pages): passed — https://hrshahravi.github.io/Hamid-ravanplus/
- **visual-review** (rooms mobile/desktop): passed on `53ba32e`; the final
  `noor-v2-room-*` pictures are copied from that passing run (the room code is
  unchanged in the final commit; only Noor's shader simplification and morph
  pruning happened afterwards).
- FreeMilk preview (`publish_preview`):
  https://hamid-ravanplus-fqbz--preview.freemilk.app
- Public FreeMilk Publish in Project Details still requires the user's FreeMilk
  account sign-in in Settings.
- The final code commit `6ec2f26` passed all four workflows (build, e2e, shots,
  deploy); the assessment-room visual-review picture was replaced afterwards
  with the one from that passing run.

## Physical-device testing status

- **iPhone Safari, iPad Safari, Android Chrome:** not run. This environment has
  no physical devices; automated browser tests run in headless Chromium
  (software WebGL). Their results must not be read as physical-device results.
- **WebGL initialisation:** automated canvas mount verified in Chromium at
  phone and desktop viewports; physical-device GPU init not tested.
- **Orientation changes:** not explicitly exercised in the automated suite;
  room layout uses responsive viewport sizing. Physical rotation not tested.
- **Audio / microphone permissions:** the existing `useSpeechVoice` path is
  unchanged and covered by its unit tests; a real microphone permission prompt
  and speech-synthesis sync were not run on a physical phone. Persian viseme
  driving is unit-tested through the viseme mapping and seen in the browser
  visual review only for the idle/listening frames.
- **All eight rooms:** verified in the automated visual review pictures (same
  Noor, seated at each room's furniture); physical-device rendering not tested.
- **Memory / thermal / long session:** not measured beyond the headless heap
  sample above.

## Pictures

- Visual remediation acceptance set (current):
  `visual-review-ci/noor-v2-face-mobile.png`,
  `noor-v2-face-desktop.png`, `noor-v2-full-mobile.png`,
  `noor-v2-full-desktop.png`, `noor-v2-chat-mobile.png`,
  `noor-v2-chat-desktop.png`, `noor-v2-consult-mobile.png`,
  `noor-v2-consult-desktop.png`, and all eight
  `noor-v2-room-<id>-mobile.png` / `-desktop.png` pictures.
- Earlier pass pictures (`visual-review-ci/premium-*.png`, `room-*.png`,
  `docs/avatar-preview-*.png`) remain for comparison.

## Honest limits

- Rocketbox is a real-time research avatar: game-ready topology with 2048 px
  source textures, not a film-grade high-poly sculpt or scan. The visual quality
  comes from the PBR maps and the 57 ARKit/Persian blendshapes.
- The premium GLBs have no keyframed body clips; subtle motion is driven in
  Three.js while all facial movement uses real morph targets.
- Physical iPhone/iPad/Android performance, Safari WebGL/KTX2 behaviour and
  microphone permissions remain to be confirmed on real devices.
- **No roadmap ticket was implemented or changed** in this mission.
