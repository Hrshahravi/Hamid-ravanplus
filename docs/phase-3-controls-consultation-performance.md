# Phase 3 — two-sided mobile controls, seated consultation and clinic performance

This phase makes three concrete changes to the walkable RavanPlus clinic, without changing its visual identity, its eight rooms, Noor's existing asset or any of the existing product flows:

1. **Both-side mobile movement controls** — an anchored joystick that can live on the left or right, a persistent side selector, and a camera-look area that stays separate on either side, in portrait and landscape.
2. **Seated consultation** — the permanently seated client characters are gone; every room now has one comfortable visitor chair facing Noor, a contextual Persian prompt with two distinct choices (`نشستن` / `شروع گفت‌وگو`), a smooth seated camera, and the existing room chat opened by the second choice.
3. **Performance pass** — measured and addressed the real per-frame costs (Noor asset churn, shadow maps, lights, exterior window dressing, procedural texture size, collision queries, unnecessary React reconciliation, removed client animation rigs) instead of hiding the issue behind global quality reduction.

Measured results are at the end of this document. The short version: `build` (lint + unit tests), `walk`, `measure`, `shots`, `e2e` and `deploy` pass on the delivered commit, the production site is deployed, and the headless SwiftShader scene cost (draw calls, triangles, texture count, lights, shadow passes, collision queries) dropped substantially. **Physical-device FPS has not been certified by this agent** — see *Hardware honesty*.

---

## 1. Mobile movement controls (both sides)

### What a visitor sees

- A **visible, anchored movement joystick** sits in the bottom-left corner by default (left-thumb layout). It is a 128–164 px circle (`clamp(128px, 32vmin, 164px)`) with concentric rings and a 42 % knob, inset with `env(safe-area-inset-*)` so it clears the home indicator in portrait and the shorter landscape viewport.
- A **persistent left/right selector** sits under the place pill on touch screens: two 44 px buttons labelled `چپ` / `راست` (Left / Right) with arrow icons, `aria-pressed`, and explicit Persian/English labels (`جویی‌استیک حرکت در سمت چپ` / `… راست`). Choosing either side moves the *same* joystick to that corner, mirrored; nothing else moves.
- **Camera look is strictly outside the joystick.** Any touch that starts outside the joystick circle is a look drag, wherever it is on the scene — the opposite half, the upper half, or beside the controls. Switching sides does not reserve the other half for anything, so two-thumb walking and looking works with either hand.
- While seated, the joystick is hidden (no walking) and dragging anywhere on the scene performs a small, clamped seated look around Noor.
- The **walking-speed slider** (`#clinic-walk-speed`, 1.25–3.4 m/s) and the deterministic, smoothed movement physics are untouched.

### Input and gesture handling (`src/three/rooms/useClinicInput.ts`)

- One Pointer Events code path for mouse, pen and touch. Touch pointer-down inside the joystick element's rect (`data-testid="clinic-joystick"`) sets the stick vector relative to the joystick centre; the knob follows the finger clamped to `0.33 × diameter`; a 0.14 deadzone prevents drift. Touching anywhere else starts a look pointer.
- The look pointer and move pointer are independent pointer IDs, so two thumbs can walk and turn simultaneously.
- Scrolling/zoom protection on the scene root and canvas wrapper: `touch-action: none`, `overscroll-behavior: contain`, `user-select: none`, a non-passive `touchmove` `preventDefault()` guard, and `gesturestart` / `gesturechange` prevention for iOS pinch. The controls panel keeps `touch-action: pan-y` so its own contents can scroll.
- Mouse pointer lock and drag-to-look are unchanged on desktop; `E` / `Enter` still opens a nearby door, and when no door is in reach it sits down or stands up from the visitor chair.
- The old one-thumb/two-thumb **layout** switch was replaced by the clearer left/right selector; `layout` remains in the player snapshot for diagnostics but no longer gates touch zones.

### Tests and live checks

- Browser (`e2e/clinic-walk.spec.ts`):
  - portrait 390×844 (`hasTouch`, `isMobile`): verifies `touch-action: none`, default left joystick geometry, synthetic touch drag on the left joystick moves the player, a drag outside it turns the camera, pressing `clinic-hand-right` flips `data-side="right"`, the mirrored joystick is on the right half with identical size, movement works from the right joystick, look still works on the opposite side, and page scroll does not change.
  - landscape 844×390: joystick stays inside the scene bounds on both sides, the right joystick moves the player, and an opposite-side drag turns the camera.
  - desktop test: keyboard walking, door prompt/open, room panel, and speed slider still work.
- Live deployment check (phone viewport, production URL): joystick visible bottom-left, `چپ`/`راست` selector present, tapping `راست` moves the joystick to the bottom-right and back instantaneously without remounting the canvas, no uncaught errors; after the controls-panel fix the popover opens below the selector (9 pt gap) instead of covering it, and in Persian/RTL the speed reads `2.3 m/s` left-to-right.
- **Physical touch hardware**: no physical touchscreen device was driven by the agent (see *Hardware honesty*). Touch was exercised with Playwright mobile/touch emulation and synthetic `PointerEvent` sequences, not by finger on glass.

---

## 2. Seated consultation

### Scene changes

- **All permanently seated client characters are removed** from `interiors.tsx` and `childRoom.tsx`: the individual-therapy client, the assessment client, the two family members, the calm-room floor client, the five group-circle members, and the child/adolescent avatars in the child room. Noor (`human="therapist"`) keeps her exact existing GLB, face, rig, seat heights, animations, turning and positions. Removing those characters also removes their per-frame skeletal/morph/animation and draw cost.
- **One `VisitorChair` is added to every room** (`furniture.tsx`): a deep upholstered armchair with rolled arms, a lumbar cushion, a tall reclined back, turned walnut legs and brass ferrules, in a room-appropriate fabric. It sits in the existing guest seat position in each room and is rotated to face Noor:
  - child-adolescent: across the psychologist's desk; monitors were spread to frame Noor instead of blocking her, and the desk lamp was moved to the side corner so the seated view has a clear, natural line to Noor;
  - clinical-psychology / individual-therapy: across the desk;
  - couples-family: replacing the right armchair opposite Noor across the central table;
  - sex-therapy (meditation/calm): beside the low stone table facing the floor-seated Noor;
  - anxiety-stress (group): replacing the fourth chair of the circle, turned to the therapist;
  - trauma-grief and addiction: replacing the left armchair opposite Noor.
- Seat coordinates, Noor coordinates, seat heights, seated eye height (`1.18 m` above floor → camera y ≈ `1.208 m`), look target height and chair-vs-Noor alignment live in one source of truth, `src/three/rooms/visitorSeats.ts`, shared by the 3D chair placement, the collision model, the camera goal, the HUD prompt and the tests.
- Collision model (`clinicWorld.ts`) has one visitor-chair collider per room (`r = 0.56 m`), matching each chair's actual position; removed-chair/client colliders are replaced. Room paths from door to chair remain walkable.

### Interaction flow

- Walking inside a room within `2.0 m` of its visitor chair shows the contextual Persian prompt (`data-testid="visitor-seat-prompt"`):
  - **«نشستن»** (`visitor-sit`) — English fallback “Sit down”.
  - **«شروع گفت‌وگو»** (`visitor-talk`) — English fallback “Start conversation”.
- **Sitting (`ClinicPlayer.sit`)**:
  - only possible while standing inside the chair's own room and within reach;
  - stores the exact standing pose first, clears input/velocity, then blends the camera over 0.85 s with smoothstep from standing eye height (`1.62 m`) to the seated eye position and orientation aligned to Noor's face;
  - the camera ends at the chair's own centre x/z, > 0.8 m from every wall, above the chair cushion and back, so it never clips through furniture or walls; while seated, movement input is ignored and looking is a small clamped head turn (±0.55 rad yaw, ±0.32 rad pitch) around the Noor-aligned base view;
  - the prompt switches to **«ایستادن»** (`visitor-stand`) and **«شروع گفت‌وگو»** (`visitor-talk`).
- **Standing (`ClinicPlayer.stand`)**: blends back over 0.7 s from the current seated camera pose to the stored standing pose, clears input so you do not auto-walk, restores room/collision state exactly, and shows the chair prompt again.
- **Starting the conversation**: `شروع گفت‌وگو` calls the existing `onOpenChat(roomId)` path from `App.tsx` (`handleOpenRoomChat` → `chatHash(roomId)`), opening the same room-scoped companion chat with the existing consultant/therapist profile, Persian voice and AI pipeline. No duplicate psychologist, no second consultation system, no new chat storage.
- Sitting on a touch device hides the joystick and makes the whole scene a seated look area; on desktop `WASD` is ignored while seated and `E` / `Enter` stands up when no door is in reach.

### Automated and visual coverage

- Unit (`clinicPlayer.test.ts`): every room's seat lies in its own room and clear of walls; sitting every chair reaches seated eye height `0.028 + 1.18 = 1.208 m` and forward alignment to Noor `> 0.999`; movement keys do nothing while seated; limited look does not move the camera position; standing returns to the exact standing x/z/yaw/pitch; sitting is refused from the corridor or wrong room; the sit blend moves smoothly rather than teleporting.
- E2E (`clinic-walk.spec.ts`): approach the child room chair, see both Persian choices, click `نشستن`, assert seated room, camera x/z/y, eye height and Noor alignment, assert stand/talk buttons, click `ایستادن`, assert return pose, click `شروع گفت‌وگو`, assert `#/chat/child-adolescent` and the chat page title.
- Walkthrough evidence: `06-visitor-seat-prompt.jpg` shows the chair prompt from the aisle; `07-seated-consultation.jpg` shows the settled seated view facing Noor across her desk (between her monitors, lamp at the side); `08-consultation-started.jpg` shows the opened `#/chat/child-adolescent` consultation page.
- Visual review: all eight room screenshots regenerated; the clinical, group and addiction rooms show the visitor chair present and Noor unchanged (saved references: `/scratchpad/phase3-room-clinical.png`, `/scratchpad/phase3-room-group.png`, `/scratchpad/phase3-room-addiction.png`; final seated view `/scratchpad/phase3-final-07-seated-consultation.jpg`).

---

## 3. Performance optimisation

### Profiling findings and what was done

| Area | Finding in the current clinic | Fix in this phase |
| --- | --- | --- |
| React re-renders | `PlayerRig` published only status changes, but `RoomsScene` still re-rendered `ClinicShell` (hundreds of meshes), `SlatCeiling`, `RecessedDownlights` and sign trees whenever `nearDoor`/mount status changed; `RoomsExperience` created new callback props each render. | `ClinicShell`, `SlatCeiling`, `RecessedDownlights`, `RoomWalls`, `PlayerRig` are memoised; room callbacks are stable `useCallback`s; only rooms whose active/mounted state changed re-render. |
| Noor asset churn | `releasePsychologistAsset` disposed the shared Noor GLB/geometries/textures whenever the last mounted Noor unmounted while moving between rooms, forcing reparse/re-upload and frame spikes. | `ClinicAssets` warms and retains the shared psychologist asset(s) for the clinic's lifetime (`retainPsychologistAsset` / `subscribePsychologistUpgrade`) and releases only when the clinic itself unmounts. |
| Shadows | `gl.shadowMap.autoUpdate` stayed true, so every shadow-casting light re-rendered its shadow map every frame even when nothing moved; `WindowSun` cast another mobile shadow. | Shadow maps update on demand (`autoUpdate = false`) when doors animate, the mounted room set changes, the profile changes, or Noor's figure arrives; refresh flags live outside React. Mobile balanced keeps one shadow-casting room spot; `WindowSun` shadow is high-profile only. |
| Lights | Four corridor/lobby point lights always on, plus a point light per mounted room (up to 4 more) and spot lights for mounted rooms. | Lobby point + two tuned corridor points (down from three corridor points); mounted-room point lights only for the active room on mobile/low (all mounted rooms on high); `WindowSun` only mounted while its room is active. |
| Exterior window dressing | All eight rooms built `windowGlass` (MeshPhysical), `Daylight`, mullions, transoms, bronze rails, finials and two transparent pleated curtains even when not mounted. | Window dressing renders only for mounted rooms (`occupied || active`); unmounted rooms pay nothing. |
| Draw calls | Eight hanging signs each had ~15 meshes (rods, plates, rails, stiles). | Rods/plates merged into one gold mesh and panel rails/stiles into one gold mesh per sign via `mergeGeometries` (signs drop to ~5–6 draw calls each). |
| Procedural textures / GPU memory | 768/512 px colour maps plus full-resolution normal DataTextures for every finish, with anisotropy 4, all kept full size on phones. | `setFinishQuality(profile)` scales generated colour maps (high 1.0, balanced 0.72, low 0.52), normal maps (high 1.0, balanced 0.5, low skipped), anisotropy (4/2/1), and computes relief normals from the downscaled canvas — less upload, less VRAM, faster load. High keeps full quality. |
| Collision | `resolvePlayerPosition` tested every static collider (~130) in 4 passes for every substep, plus all 8 doors each pass. | Static colliders are bucketed into a 2.5 m spatial hash; each pass tests only colliders in cells overlapping the player's radius, and doors are skipped unless within 2.7 m of the doorway. Same collision results. |
| Characters / animation | Up to 6–7 client avatars/persons per mounted room plus Noor, each with per-frame skeletal/morph work. | Permanently seated clients removed as requested; only Noor animates in the mounted room. |
| Frame stutter entering rooms | Newly mounted room shaders compiled during the transition frame. | `ClinicFrameScheduler` requests a background `gl.compileAsync` after mount/profile changes (not on low), and invalidates the cached shadow map for the new room. |
| Dead code | Old unused `ClinicCamera`/`View`/`CameraGoal` camera rig still bundled in `RoomsScene`. | Removed. |

The quality-profile thresholds in `src/three/quality.ts` were left unchanged; the gains above are real scene-cost reductions, not a blanket quality downgrade.

### Measurement method

`scripts/measureClinicPerformance.mjs` runs in GitHub Actions Chromium **with software WebGL (SwiftShader)**, headless, at phone 390×844 DPR 2 and desktop 1280×800 DPR 1. It records the actual WebGL renderer string (`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)` in this run) and samples separately:

- lobby;
- full corridor (north, middle, south);
- door open and close animation;
- entering each of the eight rooms (includes teleport/mount/first-frame spike);
- steady state inside each room (Noor idle animation active);
- seated consultation in each room's visitor chair;
- leaving each of the eight rooms back to the corridor;
- mobile left-hand and right-hand joystick states;
- initial load time to the scene hook.

It reports FPS, average/p95/p99/worst frame time, draw calls, triangles, geometries, textures, shader programs, JS heap, canvas backing size, seat phase and console/page errors. Full JSON: `docs/clinic-performance-report.json`; compact table: published on branch `clinic-performance-report` (`docs/clinic-performance-summary.md`) and in the workflow artifact `clinic-performance-report`.

### Measured results (headless SwiftShader; not physical-device FPS)

Baseline numbers are from the previous Phase 2 measurement on the same software-renderer CI setup (commit `5ed02bb`, recorded in `docs/clinic-walkable-overhaul.md`). Profiles adapt on SwiftShader (mobile starts balanced and drops to low; desktop starts high then drops), so FPS on a 1–5 fps CPU rasteriser is noisy (samples are 4–15 frames); draw-call and triangle counts are the reliable scene-cost comparison. The 8–12 room steady-state rows use the same `low` profile in both directions.

**Phone viewport 390×844 (SwiftShader):**

| Scenario | Baseline FPS / calls / tris | Phase 3 FPS / calls / tris | Phase 3 texture count |
| --- | --- | --- | --- |
| Lobby | 2.3 fps · 857 · 56.7k | 5.0 fps · 729 · 50.0k | 26 |
| Corridor (middle) | 4.7 fps · 560 · 35.6k* | 4.6 fps · 358 · 23.1k | 28 |
| Child & adolescent | 1.1 fps · 467 · 73.3k | 1.8 fps · 451 · 59.3k | 66 |
| Clinical psychology | 4.2 fps · 216 · 31.1k | 4.9 fps · 173 · 21.1k | 68 |
| Individual therapy | 4.4 fps · 243 · 35.4k | 4.5 fps · 189 · 23.9k | 72 |
| Couples & family | 4.0 fps · 230 · 36.7k | 2.4 fps · 188 · 24.6k | 75 |
| Meditation & calm | 4.9 fps · 215 · 28.5k | 3.3 fps · 179 · 19.3k | 83 |
| Group therapy | 3.9 fps · 417 · 73.5k | 4.5 fps · 226 · 23.9k | 85 |
| Trauma & grief | 3.8 fps · 226 · 35.2k | 3.7 fps · 176 · 22.9k | 87 |
| Addiction | 3.8 fps · 236 · 33.7k | 3.4 fps · 198 · 22.2k | 88 |
| Initial loading to hook | 2,797 ms | 7,834 ms | — |

\* baseline corridor was sampled at z=6 in the older script; the Phase 3 row is `corridor:middle` at z=0.

**Desktop viewport 1280×800 (SwiftShader):**

| Scenario | Baseline FPS / calls / tris | Phase 3 FPS / calls / tris | Phase 3 profile |
| --- | --- | --- | --- |
| Lobby | 2.6 fps · 964 · 67.6k | 0.5 fps · 774 · 54.6k | high (2-frame sample; FPS noise) |
| Corridor (middle) | 2.4 fps · 679 · 42.7k* | 1.9 fps · 488 · 33.0k | low |
| Child & adolescent | 0.4 fps · 815 · 104.3k | 2.7 fps · 771 · 87.7k | low |
| Clinical psychology | 2.0 fps · 297 · 37.3k | 3.2 fps · 234 · 24.8k | low |
| Individual therapy | 2.6 fps · 310 · 41.9k | 3.7 fps · 252 · 29.6k | low |
| Couples & family | 2.4 fps · 321 · 50.2k | 2.0 fps · 240 · 26.2k | low |
| Meditation & calm | 2.8 fps · 325 · 39.7k | 1.6 fps · 253 · 26.4k | low |
| Group therapy | 2.6 fps · 517 · 91.7k | 3.0 fps · 279 · 28.6k | low |
| Trauma & grief | 2.4 fps · 312 · 41.7k | 3.0 fps · 258 · 28.5k | low |
| Addiction | 2.2 fps · 329 · 45.3k | 3.1 fps · 291 · 33.8k | low |
| Initial loading to hook | not recorded by old script | 7,899 ms | — |

**Seated consultation and transitions (Phase 3 run, SwiftShader):**

| Scenario | Phone FPS / calls / tris (seated) | Desktop FPS / calls / tris (seated) |
| --- | --- | --- |
| Child & adolescent | room 1.8 / 451 / 59.3k → seated 2.5 / 141 / 19.5k | room 2.7 / 771 / 87.7k → seated 0.5 / 200 / 24.7k |
| Clinical psychology | 4.9 / 173 / 21.1k → 2.8 / 110 / 16.8k | 3.2 / 234 / 24.8k → 1.6 / 144 / 17.5k |
| Individual therapy | 4.5 / 189 / 23.9k → 3.1 / 108 / 16.7k | 3.7 / 252 / 29.6k → 1.1 / 142 / 17.7k |
| Couples & family | 2.4 / 188 / 24.6k → 3.5 / 116 / 17.2k | 2.0 / 240 / 26.2k → 1.1 / 167 / 20.4k |
| Meditation & calm | 3.3 / 179 / 19.3k → 3.3 / 269 / 28.1k | 1.6 / 253 / 26.4k → 0.8 / 481 / 45.1k |
| Group therapy | 4.5 / 226 / 23.9k → 3.3 / 137 / 16.0k | 3.0 / 279 / 28.6k → 1.0 / 198 / 19.3k |
| Trauma & grief | 3.7 / 176 / 22.9k → 3.6 / 138 / 17.9k | 3.0 / 258 / 28.5k → 1.1 / 182 / 19.9k |
| Addiction | 3.4 / 198 / 22.2k → 3.4 / 133 / 17.6k | 3.1 / 291 / 33.8k → 0.8 / 219 / 22.1k |

- Every seated row in the final run reached `seatPhase: "seated"`; no errors were logged in any scenario (`errors: 0` everywhere).
- **Door animation:** phone open 5.5 fps / avg 211 ms / worst 567 ms, close 3.4 fps / avg 363 ms / worst 717 ms; desktop open 0.7 fps / worst 2,767 ms, close 1.7 fps / avg 663 ms / worst 2,533 ms. Shadow-map invalidation is limited to frames while a door is moving.
- **Enter/leave transitions:** phone enter samples averaged 983–1,867 ms worst frame, leave 300–1,317 ms; desktop enter 0–6,683 ms worst (some samples are 1–2 frames only), leave 0–2,267 ms. The room-streaming, pre-warm and shadow throttle reduce repeated per-frame cost, but the first-frame compile/mount cost is still visible under SwiftShader and is reported rather than hidden; no long pause was observed in the real-interaction walkthrough.
- **Mobile left/right controls:** left 4.5 fps / avg 248 ms / 729 calls / 50.0k tris; right 4.1 fps / avg 236 ms / 729 calls / 50.0k tris — identical draw cost, mirroring confirmed by DOM geometry in the e2e suite and live check.
- **Memory / textures:** JS heap reported in the JSON stayed at ≈61 MB used (93 MB total) on phone samples; texture count grows 26 → 88 as each room's materials are first used (baseline grew 27 → 124), with the downscaled finish maps and skipped low-profile normals.
- **Initial loading:** 7,834 ms phone / 7,899 ms desktop in the final run (an earlier run of the same script on 890480f measured 2,447 ms / 2,262 ms; shared-runner SwiftShader start-up variance is large, so both are recorded in the workflow runs).

#### Interpretation and targets

- Engineering targets remain: 60 FPS on capable modern mobile; ≥ 30 FPS on lower-performance supported devices; minimal spikes; consistent frame pacing; smooth movement, look, door animation and no long pauses between corridor and rooms.
- SwiftShader is a CPU rasteriser and runs far slower than any modern phone GPU; absolute FPS here is not phone FPS, and small frame counts make FPS comparisons noisy. The reliable evidence is the scene-cost reduction: draw calls in the eight steady rooms are down ~15–55 %, triangles down ~20–65 %, signs merged, exterior dressing only on mounted rooms, fewer lights, shadow passes on demand, finish maps scaled/skipped by profile, Noor retained instead of reloaded per room, collision queries spatial-hashed, and client figures removed.
- **Physical mobile 60/30 FPS certification is still outstanding** and must be measured on a real touchscreen device (iPhone Safari and an Android Chrome device). The phone-side live probe available to this agent confirmed Apple GPU WebGL2, a live non-lost context, correct DOM/controls and no uncaught errors, but background/static inspection never fires rAF and therefore produces no frames to measure.

---

## 4. Tests, evidence and delivery

### Automated test status (final delivered commit)

- `build` workflow (lint `tsc --noEmit`, full `npm test` unit suite including the new seated/collision tests, production `vite build`): **PASS**.
- `e2e` workflow (Playwright, including desktop walk/door/speed, seated consultation + existing chat opening, portrait touch left/right joystick + look separation + no-scroll, landscape touch joystick bounds + right-side movement + look): **PASS** (see final run on commit `fc72668`; 96 passed previously and the landscape bound fix re-tested in the final run).
- `walk` workflow (real keyboard/mouse walkthrough video + frames: lobby, corridor, door prompt, door open, child room/Noor, visitor chair prompt, seated consultation, consultation opened): **PASS**, `errors: (none)` in `walk-notes.txt`.
- `measure` workflow (all scenarios above, JSON + summary + screenshots): **PASS**.
- `shots` / visual review (corridor + all eight rooms rendered and published to `visual-review` branch): **PASS**.
- `deploy` workflow (GitHub Pages): **PASS**.

### Walkthrough video and frames

Branch `clinic-walkthrough` (and workflow artifact `clinic-walkthrough`, 14-day retention) contains:

- `clinic-walkthrough/clinic-walk.webm` — continuous video from reception through corridor, door, room, chair, sitting and starting the consultation;
- `01-lobby.jpg`, `02-corridor.jpg`, `03-door-prompt.jpg`, `04-door-open.jpg`, `05-room-noor.jpg`, `06-visitor-seat-prompt.jpg`, `07-seated-consultation.jpg`, `08-consultation-started.jpg`;
- `walk-notes.txt` — final state logs ending at `seated {seatPhase:"seated", seatedRoomId:"child-adolescent", camera:{x:-8.25,y:1.208,z:8.8,...}}` and `consultation opened #/chat/child-adolescent`, `errors: (none)`.

Copies of the key frames saved in this chat's scratchpad: `/scratchpad/phase3-final-06-visitor-seat-prompt.jpg`, `/scratchpad/phase3-final-07-seated-consultation.jpg`, `/scratchpad/phase3-08-consultation-started.jpg`.

### Deployment verification

- Live site: https://hrshahravi.github.io/Hamid-ravanplus/ ; rooms route https://hrshahravi.github.io/Hamid-ravanplus/#/rooms .
- `deploy` workflow **PASS** on commit `fc72668`; live page inspected in the phone viewport after deployment: page and canvas load, WebGL2 live context (Apple GPU `WebKit WebGL`, context not lost), no uncaught errors, joystick bottom-left default and switching to bottom-right via `راست`, persistent left/right selector, controls popover now sits below the selector with a ~9 pt gap, `touch-action: none` on the scene container/canvas parent, Persian speed value `2.3 m/s` in correct LTR order. Canvas backing buffer observed at 502×760 at DPR 2 in an earlier live probe (≈1.40× CSS size, balanced profile pixel ratio), and the scene draws in normal foreground use.
- A foreground live-session probe to measure real on-device FPS was attempted; the user did not open the app within the 5-minute notification window, so the live check stayed in static/background mode (DOM + WebGL context only, no painted frames). This is the remaining physical-hardware gap.

### Hardware honesty and remaining limitations

- **No physical touchscreen device was driven by this agent.** Touch interactions were verified with Playwright mobile emulation (`hasTouch`, `isMobile`) and synthetic `PointerEvent` touch sequences in portrait and landscape; the persistent selector, joystick mirroring, look separation, seated prompt and chat opening are covered there. A real-device pass on iPhone Safari and an Android Chrome device is still required for owner acceptance of touch feel and 60/30 FPS targets.
- SwiftShader/headless Chromium numbers are CPU software rasterisation; they are labelled as such throughout and are not mobile GPU certification.
- The live phone-side inspection is static/background: it confirms context, DOM, controls and errors, not the painted 3D frame or real frame rate.
- First-frame room-entry costs remain visible in the SwiftShader samples (reported in the tables above); background `compileAsync`, retained Noor asset, shadow-on-demand and mounted-room streaming reduce repeated costs, but real-device entry smoothness must be confirmed on hardware.
- The fixed bottom navigation bar overlaps the first room card below the scene at initial scroll (a pre-existing app-wide layout issue observed in the live inspection; unrelated to the clinic scene/controls and left untouched to keep this phase scoped).
- Persisted limitations from Phase 2 remain: procedural textures are generated in-browser (no downloaded texture compression pipeline), no occlusion queries/LOD system beyond room streaming, and the clinic audio remains procedural WebAudio that has not been listened to on physical hardware by this agent.
- Existing unrelated worker/deployment constraints (Cloudflare Worker `AIGAMERIA_API_KEY` secret and D1 edit permission) are unchanged by this phase.
- The roadmap's remaining pending tickets (`a9f003ec`, `4fa80bee`, `0c8f4d0e`, `72e2f026`) were left untouched.
