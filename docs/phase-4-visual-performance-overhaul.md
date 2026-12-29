# Phase 4 — clinic visual overhaul and movement performance

This phase improves the visual quality of all eight walkable clinic rooms and removes the real causes of movement lag, without removing any room, changing Noor's GLB/appearance/animations, or turning the continuous walkable clinic into page navigation. Chat, consultation, the therapist directory and booking are untouched.

The deliverables are covered below: the baseline audit and root causes, the rendering and movement changes, measured before/after performance with the required frame-time metrics, before/after pictures of all eight rooms, and the limits of what was verified.

**Important honesty note up front:** the only automated frame-rate evidence available in this environment is headless Chromium with software WebGL (SwiftShader) in GitHub Actions. It is useful for deterministic scene-cost comparison (draw calls, triangles, textures, errors, scripted scenarios) but is **not** physical mobile GPU certification. A physical-device measurement was requested twice through FreeMilk's foreground prompt, but the app was not opened to the foreground during either window, so no real iOS/Android hardware FPS was collected. The 60 FPS high-end mobile, 30 FPS mid-range mobile and 60 FPS desktop targets are therefore stated as design targets, not as certified results.

---

## 1. Baseline audit and root cause of the lag

Baseline instrumentation is commit `a73dddb` ("test(clinic): measure 1% low, frame pacing and continuous move-look"). Its full measurement is saved unchanged at [`docs/phase-4/baseline-performance-summary.md`](phase-4/baseline-performance-summary.md) (measured 2026-12-29T10:04:37.370Z, headless Chromium / SwiftShader, `physicalDevice: false`). Baseline pictures of all eight rooms are in [`docs/phase-4/before-*.png`](phase-4/).

The complete walkable clinic was profiled across the lobby, full corridor, doors, all eight rooms, seated consultation and left/right touch-control layouts, including continuous movement with camera rotation (`corridor:move-look`, `lobby:rotate-look`). The baseline scene cost was:

- **Draw calls:** 729 in the lobby and 358 in the mid-corridor on the phone viewport; 173–451 per room on phone, and 234–771 per mounted room on desktop (child room worst). Every room was built from hundreds of separate small meshes (trim, slats, legs, books, ornaments, fittings, signs).
- **Geometry:** 50,004 triangles in the lobby, 23,082 in the mid-corridor, 19,282–59,318 per room.
- **Textures:** 26–29 in the lobby/corridor and 74–88 in the rooms.
- **Frame pacing:** average FPS on the software rasteriser was 1.6–8.4 on phone and 0.2–4.2 on desktop; 1 % low FPS and p95/p99/max frame times exposed long stalls rather than steady slow rendering. Entering a room produced multi-second frames (e.g. `enter:child-adolescent` 1,466.6 ms average with two sampled frames).
- **Runtime errors:** zero page/console errors in the baseline run.

The audit found the lag was **not just draw calls**. The main causes, in order of impact on movement:

1. **Shader-program changes on every room transition.** The per-room lights (`RoomSpot`, `WindowDaylight`, the child room's `WindowSun`, and the room point light) were conditionally mounted only while the active room was mounted/active. Three.js compiles a material program for the exact light counts it sees (`NUM_SPOT_LIGHTS`, `NUM_POINT_LIGHTS`, shadow-casting counts). Walking through a door changed those counts, forcing a full recompile/upload of every lit material in view on the transition frame — a visible stall right when the visitor moves.
2. **Draw-call CPU overhead in the corridor and rooms.** Hundreds of small opaque meshes per room were sent as individual draw calls; many were visible through the corridor windows even when the visitor was not facing the room. On a phone CPU this costs more than the simple geometry itself.
3. **Fine decoration rendered at every distance.** Books, ornaments, small props and architectural ornaments were all rendered at full detail even from the far end of the 42 m corridor.
4. **Shadow and texture stalls on first use.** Room-specific textures and finish maps were generated/uploaded the first time a room was viewed; shadow maps had been made on-demand in Phase 3 but still refreshed on transition, and the new richer materials add more first-use upload work.
5. **Per-frame allocations and React churn in the movement loop.** `PlayerRig` rebuilt and sorted the mounted-room list every frame and could publish status updates repeatedly; these allocations cause GC pauses during continuous movement and input polling.
6. **Adaptive resolution thrash.** The first adaptive-resolution implementation changed the renderer pixel ratio too frequently at low frame rates, reallocating the drawing buffer while the visitor moved. This was fixed before final measurements (0.8 s minimum window, at least 12 frames, 0.75 s cooldown).
7. **Material/texture duplication.** Every hanging sign had its own canvas texture/material (16 title faces), procedural finish colour maps were not paired with roughness variation, and there was no shared studio environment for reflections. This increased shader/texture memory pressure and first-use upload cost.
8. **No occlusion or distance culling for room interiors.** The corridor portal (window/door) was not used to reject rooms outside the forward view.

The baseline also showed the software renderer's own limits: very short samples (1–32 frames) make FPS highly variable, and adaptive quality drops the profile to `low` on SwiftShader. Draw calls, triangle counts, texture counts, scripted scenario completion and errors are the reliable comparisons; software FPS is reported but not treated as physical-device certification.

---

## 2. Changes made

### 2.1 Rendering and movement architecture

| Problem | Change |
| --- | --- |
| Hundreds of small opaque meshes per room/corridor | **`StaticBatch`** (`src/three/rooms/staticBatch.ts`, `StaticBatch.tsx`): pure planner that groups eligible static opaque meshes by material, shadow flags, render order, attribute signature and spatial chunk (grid cells, with large room-spanning pieces in a conservative `large` bucket), then merges each bucket into one mesh. Work is time-sliced over idle callbacks (3.5 ms budget per slice) so it never blocks movement; transparent glass, skinned Noor, instanced meshes, interactive/sign-click meshes and animated objects are preserved untouched. Restoring on unmount puts the original meshes back and frees merged buffers. Unit-tested in `staticBatch.test.ts` (draw calls drop, triangle count and shadow flags preserved, transparent/instanced objects untouched, restore works). |
| Rooms drawn through walls / out of view | **`RoomPortal`** (`StaticBatch.tsx`) around each room interior: when the visitor is outside the room, the interior is skipped unless a window or door opening is inside the forward horizontal FOV plus hysteresis margin, or the visitor is inside the room. |
| Fine props drawn from across the corridor | **`DetailLod`** (`StaticBatch.tsx`) with per-instance bounding-box centre (not world origin) and visible hysteresis: fine decor (books, bowls, sculptures, desk objects, ornaments, corridor niches/emblems) hides beyond 9–17 m. |
| Light count changes causing shader recompiles on room entry/exit | **Shared fixed light rig** (`src/three/rooms/roomLighting.ts`, `ActiveRoomLights.tsx`): one ceiling point and two spots are mounted once for the whole clinic. Switching room only updates their positions, targets, colours and intensities; the scene's light count and shadow-casting count never change between corridor and room. The rig preserves the seven rooms' original key spot + window daylight + point light; the child room keeps its window sun and desk key with a raised ceiling point (7.4 vs 6.5) replacing the two weaker play/lounge fills so the light count stays identical across all eight rooms. Shadow maps remain on-demand, refreshed through `requestClinicShadowRefresh` / `ClinicFrameScheduler`. |
| Texture duplication and flat indirect light | **HDR studio environment** (`studioEnvironment()` in `finishes.ts`): procedural 256×128 half-float equirectangular studio map (no external asset/network fetch) used for PBR reflections, with per-profile intensity (high 0.74, balanced 0.60, low 0.44). **Roughness variation maps** (`roughnessFor()`) derived from the colour-map canvases and cached (128 px, WeakMap), applied to oak, stone, marble, travertine, walnut, bronze, fabrics, leather, rugs, ceramics, plaster and microcement. PBR values (roughness, clearcoat, metalness, envMapIntensity) tuned per material. |
| Sixteen sign title textures/materials | **Shared sign atlas** (`signFaceMaterial`/`signFaceGeometry` in `finishes.ts`, `signLines.ts`): one 1024×3072 atlas and one material for all door signs; hanging sign rods/frames remain merged with `mergeGeometries`. |
| Texture/finish first-use stalls on room entry | **Idle finish-map prewarm** (`finishWarmupSteps()`): 17 warm-up steps processed one per idle slice while the visitor is in reception, plus background `compileAsync` after mount changes (`ClinicFrameScheduler`, skipped on low). |
| Adaptive resolution thrash | **`RenderScaleSync`** in `QualitySync.tsx` + `adaptivePixelRatio`/`nextAdaptiveScale` in `quality.ts`: dynamic resolution behind the profile budget (scale 0.62–1.0, target 16.7/20/33.3 ms for high/balanced/low), with minimum 12 frames, 0.8 s elapsed, 0.75 s cooldown before `setDpr`. This is a frame-time safety valve on top of the profile, not a global pixel-ratio reduction. |
| Per-frame allocations in the movement loop | **`PlayerRig`** caches the mounted-room array/key and status comparison fields; mounted list is recomputed only on room/profile change or every 0.22 m of travel; audio ambience updates only on room/zone change. No per-frame array allocation/sort or status churn. |
| Rare merge edge case | `StaticBatch` verifies the merged geometry actually carries a `position` attribute and skips an unmergeable bucket (leaving its originals in place) inside a per-bucket guard, so a batch race cannot surface as an uncaught frame error. |
| Touch scroll interference while moving | `Canvas` style `touchAction: 'none'` alongside the existing scene-root touch/overscroll guards. |

No visual detail was removed for the benchmark: all eight rooms remain, Noor's GLB, materials, KTX2 textures, rig, animations and appearance are untouched, the visitor seats and consultation flow are unchanged, and the richer room dressing is in addition to the existing furniture.

### 2.2 Visual overhaul of the eight rooms

All rooms share the upgraded PBR finishes, studio reflections, roughness variation, architecture (crown moulding, coves, baseboards, pilasters, painted wall/ceiling AO bands and corner occlusion), ceiling timber/plaster treatments and window daylight. Each room also received its own distinct additions rather than a repeated template:

| Room | Distinct design and additions |
| --- | --- |
| **Child & adolescent psychology** (`child-adolescent`) | Play corner with cloud mobile, paper bunting, child gallery art cluster, oak wall panelling, slate/veneer slat wall, raised daylight window, two desk workstations, toy shelf and book row, floor lantern, additional flanking artworks and plants; existing play rug, dollhouse, blocks, easel and Noor at the desk preserved. |
| **Psychological assessment** (`clinical-psychology`) | Neutral plaster with acoustic felt partition, glazed observation panel with lit header, marble-topped assessment desk, monitor, ergonomic chairs, testing materials, display shelf, wall clock, botanical vase, sculpture, floor plant, extra flanking artwork and book row; larger rug and richer storage. |
| **Individual psychotherapy** (`individual-therapy`) | Walnut veneer walls, travertine partition, walnut slat feature wall, large artwork and console with book row, marble desk, table lamp, wall clock, floor mirror, floor lantern, botanical vase and sculpture, side table, tall plant and additional artwork. |
| **Couples, divorce & family therapy** (`couples-family`) | Parquet floor, acoustic fabric panels, stone face, three-seat sofa with two armchairs, central coffee table with botanical vase/glassware, pendant lamp over the table, console with book row and sculpture, floor mirror, extra flanking artworks, plants and floor lamp. |
| **Meditation & calming** (`sex-therapy`) | Stone floor, microcement/travertine walls, stone focal wall and niche, enlarged woven rug, cushions, low stone table, sand garden, lantern cluster, floor lantern, paper pendant, floor lamp, extra artwork, plants and planter; Noor remains seated on the floor. |
| **Group therapy** (`anxiety-stress`) | Oak floor, acoustic felt walls, timber slat wall, plaster ceiling with glowing ring above the nine-chair circle, large rug, console with sculpture/glassware and book row, floor mirror, additional artworks and two plants; visitor chair preserved in the circle. |
| **Trauma & grief therapy** (`trauma-grief`) | Warm plaster/microcement, timber slat wall, niche and wall glow, sofa, visitor chair, armchair, coffee table with botanical vase/bowl, side table and table lamp, console with book row and sculpture, shelf unit, floor lantern, extra artwork, plants and soft cushions. |
| **Addiction & compulsive behaviour** (`addiction`) | Stone floor, sage microcement, walnut slat wall, green wall and niche, deep armchairs around a round table with bowl, console with book row/sculpture/object group, mirror, pendant lamp, floor lantern, book row, extra artwork, plants and softened sage palette. |

The per-room no-dup design is verified in the after pictures in section 4.

### 2.3 Key files

- New: `src/three/rooms/staticBatch.ts`, `StaticBatch.tsx`, `staticBatch.test.ts`, `roomLighting.ts`, `roomLighting.test.ts`, `ActiveRoomLights.tsx`, `signLines.ts`.
- Changed: `src/three/rooms/RoomsScene.tsx`, `interiors.tsx`, `childRoom.tsx`, `furniture.tsx`, `finishes.ts`, `clinicWorld.ts` (colliders for added floor furniture), `PlayerRig.tsx`, `src/three/quality.ts`, `QualitySync.tsx`, `quality.test.ts`, `scripts/measureClinicPerformance.mjs`, `scripts/recordClinicWalk.mjs`, `e2e/clinic-walk.spec.ts`, `package.json`, `.github/workflows/clinic-performance.yml`.
- Docs: `docs/phase-4/baseline-performance-summary.md`, `docs/phase-4/before-*.png`, `docs/phase-4/after-*.png`, `docs/phase-4/final-performance-summary.md`.

---

## 3. Measured before / after performance

### Measurement method

- **Baseline:** commit `a73dddb`, full table in [`docs/phase-4/baseline-performance-summary.md`](phase-4/baseline-performance-summary.md), measured 2026-12-29T10:04:37.370Z.
- **Final:** commit `4757b81`, full table in [`docs/phase-4/final-performance-summary.md`](phase-4/final-performance-summary.md). Both runs are from the same GitHub Actions workflow (`Clinic performance`), headless Chromium + SwiftShader software WebGL, phone viewport 390×844 @2x and desktop 1280×800 @1x. The JSON reports are published on the `clinic-performance-report` branch of the repository.
- **Scenarios:** lobby, rotating look in the lobby, corridor north/middle/south, continuous corridor movement with camera look (`corridor:move-look`), door open/close animation, left- and right-hand touch control layouts, entering and leaving each of the eight rooms, steady state in each room with Noor's idle animation, and seated consultation in every visitor chair. Every row records FPS, 1 % low FPS (from p99), average/p50/p95/p99/max frame time, standard deviation, percentage of frames within the 16.7 ms (60 FPS) and 33.3 ms (30 FPS) budgets, sample frame count, draw calls, triangles, textures, active quality profile, seat phase and errors.
- **Software-renderer caveat:** SwiftShader is a CPU rasteriser and adaptive quality drops to `low` on it; a run samples only 2–15 frames in many rows, so single-run FPS differences of ±2–3 fps are noise. Draw calls, triangles, texture counts, state transitions, scripts and error counts are the deterministic comparisons. The FPS figures below are **not** physical-device certification.

### 3.1 Deterministic scene cost (scene cost before vs after)

These numbers do not depend on SwiftShader frame noise. They show the effect of batching, portal culling, LOD, shared materials and the added room decoration together.

| Viewport / scenario | Draw calls (before → after) | Triangles (before → after) | Textures (before → after) |
| --- | --- | --- | --- |
| Mobile lobby | 729 → **523** (−28 %) | 50,004 → 44,408 (−11 %) | 26 → 26 |
| Mobile corridor middle | 358 → **262** (−27 %) | 23,082 → 19,120 (−17 %) | 28 → 29 |
| Mobile corridor south | 155 → **119** (−23 %) | 8,676 → 9,168 (+6 %) | 34 → 37 |
| Mobile corridor move-look | 615 → **392** (−36 %) | 41,990 → 29,618 (−29 %) | 52 → 60 |
| Mobile door open | 324 → **197** (−39 %) | 41,290 → 61,246 (+48 %)* | 72 → 81 |
| Mobile steady room average (8 rooms) | 222.5 → **151.8** (−32 %) | 27,137 → 35,286 (+30 %) | 81.6 → 91.4 |
| Mobile child room (worst case before) | 451 → **241** (−47 %) | 59,318 → 69,470 (+17 %) | 74 → 83 |
| Mobile all rooms, range | 173–451 → **119–241** | 19,282–59,318 → 25,254–69,470 | 74–88 → 83–98 |
| Desktop lobby | 774 → **558** (−28 %) | 54,600 → 47,656 (−13 %) | 29 → 31 |
| Desktop corridor middle | 488 → **369** (−24 %) | 33,026 → 29,244 (−11 %) | 44 → 50 |
| Desktop steady room average | 322.3 → **227.0** (−30 %) | 35,707 → 45,350 (+27 %) | 85.5 → 97.5 |
| Desktop child room | 771 → **466** (−40 %) | 87,726 → 93,114 (+6 %) | 77 → 88 |

\* The door-open sample in the child room is now much richer (bunting, mobile, gallery, extra furniture); delta triangles rose while draw calls fell. Calls per thousand triangles in the mobile steady rooms fell from 8.2 to 4.3 (about **−48 %**), which is the CPU overhead that matters for movement on a phone CPU.

### 3.2 Frame timing (headless SwiftShader, not hardware certification)

Phone viewport 390×844, baseline (`a73dddb`) → final (`4757b81`). All rows are software-rendered and adapt to `low` during measurement except the first rows; sample count is the number of frames in the window.

| Scenario | FPS | 1 % low FPS | Avg ms | p95 ms | p99 ms | Max ms | Std dev ms | ≤16.7 ms % | ≤33.3 ms % | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Lobby | 2.2 → 4.3 | 0.6 → 1.0 | 433.3 → 244.4 | 1716.6 → 1016.7 | 1716.6 → 1016.7 | 1716.6 → 1016.7 | 518 → 340.8 | 0 → 33.3 | 0 → 60 | 9 → 16 |
| Lobby rotate-look | 4.7 → 5.7 | 1.7 → 1.4 | 231.7 → 190.3 | 583.2 → 716.6 | 583.2 → 716.6 | 583.2 → 716.6 | 200.7 → 208.7 | 40 → 25 | 40 → 41.7 | 11 → 13 |
| Corridor middle | 5.3 → 10.9 | 2.9 → 2.0 | 191.7 → 95.5 | 350 → 216.7 | 350 → 499.9 | 350 → 499.9 | 80.6 → 95.6 | 0 → 15.4 | 8.3 → 30.8 | 13 → 27 |
| Corridor south | 8.4 → 16.9 | 4.0 → 8.6 | 119.2 → 59.9 | 250 → 116.7 | 250 → 116.7 | 250 → 116.7 | 55.4 → 30.5 | 0 → 7.4 | 15.4 → 22.2 | 14 → 28 |
| Corridor move + look | 1.6 → 3.7 | 0.4 → 0.7 | 805.5 → 293.7 | 2300 → 1516.6 | 2300 → 1516.6 | 2300 → 1516.6 | 1057.3 → 468.4 | 33.3 → 12.5 | 33.3 → 12.5 | 4 → 9 |
| Door open animation | 5.9 → 6.2 | 2.7 → 1.4 | 160 → 186.1 | 366.7 → 699.9 | 366.7 → 699.9 | 366.7 → 699.9 | 144.8 → 239.3 | 0 → 16.7 | 40 → 33.3 | 6 → 7 |
| Door close animation | 4.6 → 2.9 | 1.9 → 1.9 | 266.7 → 391.7 | 533.3 → 516.6 | 533.3 → 516.6 | 533.3 → 516.6 | 182.9 → 124.9 | 0 → 0 | 25 → 0 | 5 → 3 |
| Controls left-hand | 5.4 → 5.9 | 1.6 → 2.5 | 204.2 → 187 | 633.3 → 400 | 633.3 → 400 | 633.3 → 400 | 185.5 → 148.2 | 12.5 → 22.2 | 12.5 → 22.2 | 9 → 10 |
| Controls right-hand | 5.4 → 5.6 | 2.4 → 2.6 | 196.7 → 190 | 416.7 → 383.3 | 416.7 → 383.3 | 416.7 → 383.3 | 105.1 → 85 | 0 → 0 | 10 → 10 | 11 → 11 |
| **Steady room average (8 rooms)** | 4.14 → **4.33** | 1.95 → **2.00** | 260.8 → **227.9** | — | — | — | — | — | — | — |

Entering and leaving rooms remains the heaviest software-rendered transition (initial mount, geometry upload and first program use): on phone the final `enter:*` samples range from 338.9 ms to 1166.7 ms average (baseline 541.7–1466.6 ms, with some rows showing a single sampled frame), and `leave:*` samples 157.1–245.8 ms average. On the software renderer the door open/close and rotate-look rows are noisy because only 3–14 frames are captured; they are listed in full in the final summary rather than cherry-picked.

All-room steady-state comparison, phone viewport (steady state with Noor idle; all final rows `low` profile):

| Room | FPS before → after | 1 % low before → after | Calls before → after | Triangles before → after | Textures before → after |
| --- | --- | --- | --- | --- | --- |
| Child & adolescent | 3.0 → 3.1 | 2.0 → 1.4 | 451 → 241 | 59,318 → 69,470 | 74 → 83 |
| Psychological assessment | 5.2 → 5.0 | 1.3 → 2.2 | 173 → 145 | 21,104 → 29,350 | 76 → 85 |
| Individual psychotherapy | 4.1 → 4.5 | 2.1 → 2.2 | 189 → 150 | 23,882 → 33,032 | 80 → 89 |
| Couples & family | 3.9 → 3.9 | 1.6 → 3.3 | 188 → 155 | 24,570 → 34,436 | 80 → 89 |
| Meditation & calming | 5.3 → 4.4 | 2.1 → 1.1 | 179 → 141 | 19,282 → 30,384 | 83 → 92 |
| Group therapy | 4.5 → 4.6 | 2.1 → 1.8 | 226 → 126 | 23,860 → 28,762 | 85 → 94 |
| Trauma & grief | 3.3 → 5.0 | 1.8 → 1.9 | 176 → 137 | 22,860 → 31,602 | 87 → 96 |
| Addiction | 3.8 → 4.1 | 2.6 → 2.1 | 198 → 119 | 22,218 → 25,254 | 88 → 98 |

Desktop steady-state comparison (software renderer also dropped desktop to `low`; FPS noise is larger here because many windows contain only 2–13 frames):

| Room | FPS before → after | 1 % low before → after | Calls before → after | Triangles before → after |
| --- | --- | --- | --- | --- |
| Child & adolescent | 3.2 → 4.2 | 0.7 → 1.2 | 771 → 466 | 87,726 → 93,114 |
| Psychological assessment | 3.2 → 2.7 | 0.8 → 1.0 | 234 → 192 | 24,804 → 34,504 |
| Individual psychotherapy | 4.2 → 2.8 | 1.2 → 1.1 | 252 → 192 | 29,594 → 39,186 |
| Couples & family | 2.2 → 2.5 | 1.3 → 1.4 | 240 → 192 | 26,248 → 36,196 |
| Meditation & calming | 2.2 → 3.7 | 1.4 → 1.1 | 253 → 191 | 26,370 → 37,486 |
| Group therapy | 2.8 → 3.3 | 0.8 → 0.9 | 279 → 184 | 28,562 → 36,456 |
| Trauma & grief | 2.5 → 2.0 | 1.1 → 0.8 | 258 → 201 | 28,544 → 42,058 |
| Addiction | 1.6 → 3.6 | 0.8 → 1.5 | 291 → 198 | 33,804 → 43,800 |
| **Desktop room average** | 2.74 → **3.10** | 1.01 → **1.13** | 322.3 → **227.0** | 35,707 → 45,350 |

Initial loading (time to the clinic scene hook): phone **2,909 → 6,751 ms**, desktop **3,209 → 6,793 ms**. The increase is from generating the richer procedural finish/roughness maps, the HDR studio environment (Three.js PMREM prefiltering on first render) and the added decor; finish maps are warmed in idle slices after first paint, but the first render is still slower on software WebGL. This is a real load-time trade-off of the richer materials and is called out again in section 6.

Errors: **0** page/console errors in every baseline row and **0** in every final row. (An intermittent batch-merge page error observed during development was fixed in `4757b81` by skipping a merged bucket that lacks a position attribute and guarding each bucket; the final measurement confirms zero errors across both viewports.)

Seated consultation rows also remained stable and completed in all eight rooms; the full seated, enter and leave values for both viewports are in [`docs/phase-4/final-performance-summary.md`](phase-4/final-performance-summary.md). The software renderer has not been used to claim 60/30/60 hardware FPS: the run shows the deterministic draw-call reduction, cleaner frame budgets in the stable corridor/lobby cases, and a clean 0-error run, while physical-device acceptance remains outstanding.

---

## 4. Before / after visual comparison — all eight rooms

Pictures are element screenshots of the clinic scene at phone viewport (390×844) from the automated visual-review workflow. Baseline pictures (`before-*.png`) are from the Phase 4 baseline; the after pictures (`after-*.png`) are from the final application-code commit `4757b81`. Both are in `docs/phase-4/`.

| Room | Before | After |
| --- | --- | --- |
| Child & adolescent | ![before](phase-4/before-child-adolescent.png) | ![after](phase-4/after-child-adolescent.png) |
| Psychological assessment | ![before](phase-4/before-clinical-psychology.png) | ![after](phase-4/after-clinical-psychology.png) |
| Individual psychotherapy | ![before](phase-4/before-individual-therapy.png) | ![after](phase-4/after-individual-therapy.png) |
| Couples, divorce & family | ![before](phase-4/before-couples-family.png) | ![after](phase-4/after-couples-family.png) |
| Meditation & calming | ![before](phase-4/before-sex-therapy.png) | ![after](phase-4/after-sex-therapy.png) |
| Group therapy | ![before](phase-4/before-anxiety-stress.png) | ![after](phase-4/after-anxiety-stress.png) |
| Trauma & grief | ![before](phase-4/before-trauma-grief.png) | ![after](phase-4/after-trauma-grief.png) |
| Addiction & compulsive behaviour | ![before](phase-4/before-addiction.png) | ![after](phase-4/after-addiction.png) |

What changed visually in every room: physically based surfaces with roughness variation and HDR studio reflections instead of flat uniform response; crown/cove/baseboard/pilaster architecture and painted AO grounding; richer frame furniture and upholstery, wood, stone, marble, bronze, ceramic and glass; layered daylight plus designed practical lighting; and restrained, room-specific decoration (plants, art, books, mirrors, lanterns, vases, clocks, sculptures, bunting/mobile). Noor and the visitor seating are unchanged in all eight rooms.

---

## 5. Verification

All automated checks were run on GitHub Actions for the final code commit `b2a4877` and its application-code parent `4757b81` (the only change in `b2a4877` is the E2E click helper; the measured build and visual-review pictures are from `4757b81`, whose application code is identical). The documentation commit after it only adds `docs/phase-4/` and this report; it does not change application code.

- **Production build (build workflow, job 162474419202): passed.** `npm run lint` (`tsc --noEmit`), the full `npm test` suite — including the new `staticBatch.test.ts` and `roomLighting.test.ts`, and the existing `quality.test.ts`, `clinicPlayer.test.ts`, chat/booking/worker/domain tests — and `npm run build` (with verification that `dist/index.html` and the API address are present) all passed.
- **Production deployment (deploy workflow, job 162474705810): passed.** GitHub Pages published the final code build to https://hrshahravi.github.io/Hamid-ravanplus/.
- **Continuous clinic walkthrough (walk workflow): passed (6m29s).** The recorded first-person walk covers lobby → corridor → door prompt → opening the physical door → child room → approaching the visitor chair → sitting → standing → starting the room consultation chat.
- **Browser E2E (e2e workflow, job 162474418691): passed (9m56s).** The clinic touch-control tests (portrait 390×844 and landscape 844×390, left/right joystick placement, independent look area, speed slider, door interaction, seated consultation and start-conversation navigation), the chat suites and the rest of the browser suite passed; the seat controls are clicked directly so the slow software renderer cannot race the Sit → Stand swap.
- **Visual review (shots workflow, job 162474418952): passed (9m37s on `b2a4877`; 13m28s on `4757b81`, job 162462399824).** The workflow rendered the corridor and all eight rooms from the production build and published the pictures to the `visual-review` branch; the after pictures in section 4 were downloaded from the `4757b81` run (visual-review commit `aff3558`, whose parent is `4757b81`).
- **Clinic performance measurement (measure workflow): passed (8m18s).** The full final summary is saved in [`docs/phase-4/final-performance-summary.md`](phase-4/final-performance-summary.md); all eight rooms, seated consultations, door animation, controls and move-look completed with 0 errors recorded on both viewports.
- **Physical-device (iOS/Android) testing: not performed.** A physical-device foreground measurement was requested twice through FreeMilk; the app was not brought to the foreground during either window, so there is no real-hardware FPS certification. Touch controls were exercised through Playwright mobile/touch emulation with synthetic pointer events, not by finger on glass.

---

## 6. Limitations and honest notes

- **No physical-device FPS certification.** The physical-device foreground request was not opened (two attempts timed out), so all FPS/frame-time figures are headless Chromium + SwiftShader. SwiftShader is a CPU rasteriser: absolute FPS (0.4–16 fps depending on viewport and scene) says little about a modern phone GPU, and sample sizes are small (often 2–15 frames). Do not read the software FPS column as proof of 60/30/60 Hz on hardware.
- **Software profile adaptation.** Adaptive quality drops to `low`, and dynamic resolution scales down, on SwiftShader; desktop rows often start `high`/`balanced` and fall to `low`. Profile is recorded per row. Hardware acceptance still needs a real iPhone/Android browser measurement.
- **Initial load time under SwiftShader increased** from richer procedural finish maps, roughness maps, roughness/colour variant generation and added decor (see section 3), even though finish maps are generated one per idle slice and shaders are warmed in the background. On a real device this should be much shorter, but it was not measured on hardware.
- **Triangles rose as draw calls fell.** Batching reduces CPU draw-call overhead, while the visual overhaul adds geometry (decor, slats, foliage, furniture detail). This was deliberate — the brief forbids removing visual detail for benchmark scores — but it means the trade is not a raw triangle reduction.
- **Fixed light rig.** To eliminate shader recompiles the scene now keeps two spots and one point light mounted for all eight rooms; the child room's two low fill spots were merged into its window sun/desk/raised ceiling point. Because the rig count is fixed, the corridor/lobby shader still evaluates two zero-intensity spots where the old corridor had none; active rooms have the same two-spot + point count as before. No shadow-casting light is toggled on room entry.
- **Procedural textures are not GPU-compressed** (no KTX2/Basis for generated finish maps; only Noor's existing GLB textures keep their original compression). This keeps the project dependency-free and offline, at the cost of larger texture uploads than compressed textures.
- **First-entry cost remains.** Static batching and compile warm-up run in idle time and background `compileAsync` is skipped on `low`; the first entry to a never-seen room on a device that drops to `low` can still pay some first-use cost.
- **Real-device testing on iOS/Android** was not available in this environment; touch controls, doorway navigation and seated consultation were exercised by Playwright mobile/touch emulation and the automated walkthrough, not by finger on a physical phone.
- **Software-renderer test timeouts:** the walkthrough/E2E seat-phase waits were raised (from 10–15 s to 40 s, and the chat-route wait to 30 s) after one software-rendered run timed out while the 0.85 s seat blend played at ~1 FPS (the physics delta is clamped to 0.15 s per frame). No product behaviour or animation speed changed.
- **Other flows:** chat, consultation, therapist directory and booking were not modified and their existing tests remain green; the clinic remains one continuous walkable scene.

---

## 7. Commits and deployment

Phase 4 commits on `main` (oldest first):

- `a73dddb` — baseline measurement instrumentation: 1 % low FPS, frame pacing, continuous move-look (baseline reference).
- `5de0760` — static batching, portal occlusion culling, detail LOD, HDR studio environment, roughness maps, shared sign atlas, adaptive resolution, PlayerRig caching, finish warm-up, initial room visual overhaul.
- `fecfa69` — fix adaptive resampling cadence and per-instance LOD centres.
- `2e070a6` — expand all eight rooms with biophilic decoration, lanterns, artwork, mirrors, clocks, vases, bunting/mobile and extra fixtures; colliders updated.
- `0214157` — merge with the automated avatar-measurement commit.
- `4517791` — shared fixed two-spot + one-point room light rig so light/shadow counts never change on room entry/exit; room lighting tests.
- `fb50aad` — relax walk/E2E seat-phase timeouts for slow software renderers, capture error stacks in measurements, keep the shared rig at two spots (same per-room light count as before).
- `4757b81` — guard merged batches with no position attribute and skip an unmergeable bucket without an uncaught frame error.
- `b2a4877` — click the seat controls directly in the slow software-renderer E2E helper so a Playwright timeout after a click that already swapped Sit → Stand cannot hang the test; application code unchanged.
- Following documentation commit — adds `docs/phase-4-visual-performance-overhaul.md` and `docs/phase-4/` before/after pictures, baseline snapshot and final measurement summary (no code changes).

Production site: **https://hrshahravi.github.io/Hamid-ravanplus/** (clinic: **https://hrshahravi.github.io/Hamid-ravanplus/#/rooms**). The deploy workflow is the same GitHub Pages workflow used by earlier phases; it passed on the final code commit and was re-run on the documentation commit.
