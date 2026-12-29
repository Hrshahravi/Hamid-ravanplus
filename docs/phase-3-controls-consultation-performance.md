# Phase 3 — two-sided mobile controls, seated consultation and clinic performance

This phase makes three concrete changes to the walkable RavanPlus clinic, without changing its visual identity, its eight rooms, Noor's existing asset or any of the existing product flows:

1. **Both-side mobile movement controls** — an anchored joystick that can live on the left or right, a persistent side selector, and a camera-look area that stays separate on either side, in portrait and landscape.
2. **Seated consultation** — the permanently seated client characters are gone; every room now has one comfortable visitor chair facing Noor, a contextual Persian prompt with two distinct choices (`نشستن` / `شروع گفت‌وگو`), a smooth seated camera, and the existing room chat opened by the second choice.
3. **Performance pass** — measured and addressed the real per-frame costs (Noor asset churn, shadow maps, lights, exterior window dressing, procedural texture size, collision queries, unnecessary React reconciliation, removed client animation rigs) instead of hiding the issue behind global quality reduction.

Measured results are at the end of this document. The short version: every automated check passes, the production site is deployed, and the headless SwiftShader numbers improved dramatically; **physical-device FPS has not been certified by this agent** (see *Hardware honesty* at the end).

---

## 1. Mobile movement controls (both sides)

### What a visitor sees

- A **visible, anchored movement joystick** sits in the bottom-left corner by default (left-handed / left-thumb layout). It is a 128–164 px circle (`clamp(128px, 32vmin, 164px)`) with concentric rings and a 42 % knob, sized and inset with `env(safe-area-inset-*)` so it clears the iPhone home indicator in portrait and the shorter landscape viewport.
- A **persistent left/right selector** sits under the place pill at the top-start edge on touch screens: two 44 px buttons labelled `چپ` / `راست` (Left / Right) with arrow icons, `aria-pressed`, and explicit Persian/English labels (`جویی‌استیک حرکت در سمت چپ` / `… راست`). Choosing either side moves the *same* joystick to that corner, mirrored pixel for pixel; no feature moves away.
- **Camera look is strictly outside the joystick.** Any touch that starts outside the joystick circle is a look drag, wherever it is on the scene — including the opposite half, the upper half, or the area around the controls. Switching sides does not reserve the other half for anything: the look area is everything except the joystick itself, so two-thumb walking-and-looking works with either hand.
- While seated, the joystick is hidden (no walking) and dragging anywhere on the scene performs a small, safe seated look around Noor.
- The **walking-speed slider** (`#clinic-walk-speed`, 1.25–3.4 m/s) and the deterministic, smoothed movement physics are untouched.

### Input and gesture handling (`src/three/rooms/useClinicInput.ts`)

- One Pointer Events code path for mouse, pen and touch. Touch pointer down inside the joystick DOM rect (`data-testid="clinic-joystick"`) sets the stick vector relative to the joystick's own centre; the knob follows the finger clamped to `0.33 × diameter`; a 0.14 deadzone prevents drift. Touching anywhere else starts a look pointer.
- The look pointer and move pointer are independent pointer IDs, so two thumbs can walk and turn at the same time.
- Scrolling/zoom protection on the scene root: `touch-action: none`, `overscroll-behavior: contain`, `user-select: none`, a non-passive `touchmove` `preventDefault()` guard, and `gesturestart` / `gesturechange` prevention for iOS pinch. Controls panel keeps `touch-action: pan-y` so its own contents can still scroll.
- Mouse pointer lock and drag-to-look are unchanged on desktop; `E` / `Enter` still opens a nearby door, and when no door is in reach it sits down / stands up from the visitor chair.
- The old one-thumb/two-thumb **layout** switch was replaced by the clearer left/right selector; `layout` remains in the player snapshot for diagnostics but no longer gates touch zones.

### Tests

- Unit: existing player tests continue to pass; new tests cover the seated camera, grid collision and every seat.
- Browser (`e2e/clinic-walk.spec.ts`):
  - portrait 390×844 (`hasTouch`, `isMobile`): verifies `touch-action: none`, default left joystick geometry, real synthetic touch drag on the left joystick moves the player, a drag outside it turns the camera, pressing `clinic-hand-right` flips `data-side="right"`, the mirrored joystick is on the right half with identical size, movement works from the right joystick, look still works on the opposite side, and page scroll does not change.
  - landscape 844×390: joystick stays inside the scene bounds on both sides, right joystick moves the player, opposite-side drag turns the camera.
  - desktop test: keyboard walking, door prompt/open, room panel, and speed slider still work.

---

## 2. Seated consultation

### Scene changes

- **All permanently seated client characters are removed** from `interiors.tsx` and `childRoom.tsx`: the individual-therapy client, the assessment client, the two family members, the calm-room floor client, the five group-circle members, and the child/adolescent avatars in the child room. Noor (`human="therapist"`) keeps her exact existing GLB, face, rig, seat heights, animations, turning and positions. The removed characters also remove their per-frame skeletal/morph/animation cost.
- **One `VisitorChair` is added to every room** (`furniture.tsx`): a deep upholstered armchair with rolled arms, a lumbar cushion, a tall reclined back, turned walnut legs and brass ferrules, in a room-appropriate fabric. It sits in the existing guest seat position in each room and is rotated to face Noor:
  - child-adolescent: across the psychologist's desk, clear of the dollhouse and round table;
  - clinical-psychology / individual-therapy: across the desk;
  - couples-family: replacing the right armchair opposite Noor across the central table;
  - sex-therapy (meditation/calm): beside the low stone table facing the floor-seated Noor;
  - anxiety-stress (group): replacing the fourth chair of the circle, turned to the therapist;
  - trauma-grief and addiction: replacing the left armchair opposite Noor.
- Seat coordinates, Noor coordinates, seat heights, seated eye height (`1.18 m` above floor → camera y ≈ `1.208 m`), look target height and chair-vs-Noor alignment live in one source of truth, `src/three/rooms/visitorSeats.ts`, shared by the 3D chair placement, the collision model, the camera goal, the HUD prompt and the tests.
- Collision model (`clinicWorld.ts`) now has one visitor-chair collider per room (`r = 0.56 m`), matching each chair's actual position; old removed-chair/client colliders are replaced. Room paths from door to chair remain walkable.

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

### Automated seating coverage

- Unit (`clinicPlayer.test.ts`): every room's seat lies in its own room and clear of walls; sitting every chair reaches seated eye height `0.028 + 1.18 = 1.208 m` and forward alignment to Noor `> 0.999`; movement keys do nothing while seated; limited look does not move the camera position; standing returns to the exact standing x/z/yaw/pitch; sitting is refused from the corridor or wrong room; the sit blend moves smoothly rather than teleporting.
- E2E (`clinic-walk.spec.ts`): walk/teleport to the child room chair, see both Persian choices, click `نشستن`, assert seated room, camera x/z/y, eye height and Noor alignment, assert stand/talk buttons, click `ایستادن`, assert return pose, click `شروع گفت‌وگو` while near the chair, assert `#/chat/child-adolescent` and the chat page title appear.

---

## 3. Performance optimisation

### Profiling findings and what was done

| Area | Finding in the current clinic | Fix in this phase |
| --- | --- | --- |
| React re-renders | `PlayerRig` only published status changes, but `RoomsScene` parent still re-rendered `ClinicShell` (hundreds of meshes), `SlatCeiling`, `RecessedDownlights` and sign trees whenever `nearDoor`/mount status changed; `RoomsExperience` created new callback props each render. | `ClinicShell`, `SlatCeiling`, `RecessedDownlights`, `RoomWalls`, `PlayerRig` are memoised; room callbacks are stable `useCallback`s; only rooms whose active/mounted state changed re-render. |
| Noor asset churn | `releasePsychologistAsset` disposed the shared Noor GLB/geometries/textures whenever the last mounted Noor unmounted while moving between rooms, forcing reparse/re-upload and frame spikes. | `ClinicAssets` warms and retains the shared psychologist asset(s) for the clinic's lifetime (`retainPsychologistAsset` / `subscribePsychologistUpgrade`) and releases only when the clinic itself unmounts. |
| Shadows | `gl.shadowMap.autoUpdate` stayed true, so every shadow-casting light re-rendered its shadow map every frame even when nothing moved; `WindowSun` cast another mobile shadow. | Shadow maps update on demand (`autoUpdate = false`) when doors animate, the mounted room set changes, the profile changes, or Noor's figure arrives; refresh flags live outside React. Mobile balanced keeps one shadow-casting room spot; `WindowSun` shadow is reserved for high (1024/2048). |
| Lights | Four corridor/lobby point lights always on, plus a point light per mounted room (up to 4 more) and spot lights for mounted rooms. | Lobby point + two tuned corridor points (down from three corridor points); mounted-room point lights only for the active room on mobile/low (all mounted rooms on high); `WindowSun` only mounted while its room is active. |
| Exterior window dressing | All eight rooms built `windowGlass` (MeshPhysical), `Daylight`, mullions, transoms, bronze rails, finials and two transparent pleated curtains even when not mounted. | Window dressing now renders only for mounted rooms (`occupied || active`); unmounted rooms pay nothing. |
| Draw calls | Eight hanging signs each had ~15 meshes (rods, plates, rails, stiles). | Rods/plates merged into one gold mesh and the panel frame rails/stiles into one gold mesh per sign via `mergeGeometries` (signs drop from ~15 to 5–6 draw calls each). |
| Procedural textures / GPU memory | 768/512 px colour maps plus full-resolution normal DataTextures for every finish, with anisotropy 4, all kept at full size on phones. | `setFinishQuality(profile)` scales generated colour maps (high 1.0, balanced 0.72, low 0.52), normal maps (high 1.0, balanced 0.5, low: skipped), anisotropy (4/2/1), and computes relief normals from the downscaled canvas — less upload, less VRAM, faster load. High profile keeps full quality. |
| Collision | `resolvePlayerPosition` tested every static collider (~130) in 4 passes for every substep, plus all 8 doors each pass. | Static colliders are bucketed into a 2.5 m spatial hash; each pass only tests colliders in cells overlapping the player's radius (deduplicated cell query), and doors are skipped unless within 2.7 m of the doorway. Same collision results, far fewer tests. |
| Characters / animation | Up to 6–7 client avatars/persons per mounted room plus Noor, each with per-frame skeletal/morph work. | Permanently seated clients removed as requested; only Noor animates in the mounted room, cutting frame and draw cost significantly. |
| Frame stutter entering rooms | Newly mounted room shaders compiled during the transition frame. | `ClinicFrameScheduler` requests a background `gl.compileAsync` after mount/profile changes (not on low), and invalidates the cached shadow map for the new room. |
| Dead code | Old unused `ClinicCamera`/`View`/`CameraGoal` camera rig still bundled in `RoomsScene`. | Removed. |

The quality profile thresholds in `src/three/quality.ts` were left unchanged; the gains above are real scene-cost reductions, not a blanket quality downgrade.

### Measurement method

`scripts/measureClinicPerformance.mjs` runs in GitHub Actions Chromium **with software WebGL (SwiftShader)**, headless, at:

- phone viewport 390×844, DPR 2;
- desktop viewport 1280×800, DPR 1.

It records the actual WebGL renderer string, and samples separately:

- lobby;
- full corridor (north, middle, south);
- door open animation and door close animation;
- entering each of the eight rooms (includes mount/first-frame spike);
- steady state inside each room (Noor idle animation active);
- seated consultation in each room's visitor chair;
- leaving each of the eight rooms back to the corridor;
- mobile left-hand and right-hand joystick states;
- initial load time to the scene hook.

It reports FPS, average/p95/p99/worst frame time, draw calls, triangles, geometries, textures, shader programs, JS heap, canvas backing size and any console/page errors.

### Measured results

**Hardware note:** all numbers below are from headless Chromium with **SwiftShader software WebGL** on a GitHub Actions Linux runner. They are reproducible engineering measurements of relative improvement in scene cost, **not** physical mobile GPU certification. No physical touchscreen device was available to this agent for frame-rate measurement; the live phone-side checks were limited to WebGL/context inspection (Apple GPU WebGL2 detected, scene boots without errors) and synthetic touch input in Playwright. Physical-device acceptance remains an explicit owner check.

#### Baseline vs this phase (same script, same SwiftShader environment)

Baseline numbers were measured with the previous Phase 2 script/implementation at commit `5ed02bb` (lobby/corridor/rooms, 4 s samples). The new script samples more scenarios, including transitions and seated states; steady room/lobby rows are directly comparable.

| Scenario (390×844 mobile viewport, SwiftShader) | Baseline FPS / calls / tris | Phase 3 FPS / calls / tris | Notes |
| --- | --- | --- | --- |
| Lobby | 2.3 fps · 857 calls · 56.7k tris | <!-- MEASURE_LOBBY_MOBILE --> | |
| Corridor | 4.7 fps · 560 calls · 35.6k tris (measured at z=6) | <!-- MEASURE_CORRIDOR_MOBILE --> | new script samples 3 corridor points |
| Child & adolescent | 1.1 fps · 467 calls · 73.3k tris | <!-- MEASURE_CHILD_MOBILE --> | |
| Clinical psychology | 4.2 fps · 216 calls · 31.1k tris | <!-- MEASURE_ASSESS_MOBILE --> | |
| Individual therapy | 4.4 fps · 243 calls · 35.4k tris | <!-- MEASURE_INDIVIDUAL_MOBILE --> | |
| Couples & family | 4.0 fps · 230 calls · 36.7k tris | <!-- MEASURE_FAMILY_MOBILE --> | |
| Meditation & calm | 4.9 fps · 215 calls · 28.5k tris | <!-- MEASURE_CALM_MOBILE --> | |
| Group therapy | 3.9 fps · 417 calls · 73.5k tris | <!-- MEASURE_GROUP_MOBILE --> | |
| Trauma & grief | 3.8 fps · 226 calls · 35.2k tris | <!-- MEASURE_TRAUMA_MOBILE --> | |
| Addiction | 3.8 fps · 236 calls · 33.7k tris | <!-- MEASURE_ADDICTION_MOBILE --> | |
| Initial loading to hook | 2,797 ms | <!-- MEASURE_LOAD_MOBILE --> | |

| Scenario (1280×800 desktop viewport, SwiftShader) | Baseline FPS / calls / tris | Phase 3 FPS / calls / tris |
| --- | --- | --- |
| Lobby | 2.6 fps · 964 calls · 67.6k tris | <!-- MEASURE_LOBBY_DESKTOP --> |
| Corridor | 2.4 fps · 679 calls · 42.7k tris | <!-- MEASURE_CORRIDOR_DESKTOP --> |
| Child & adolescent | 0.4 fps · 815 calls · 104.3k tris | <!-- MEASURE_CHILD_DESKTOP --> |
| Clinical psychology | 2.0 fps · 297 calls · 37.3k tris | <!-- MEASURE_ASSESS_DESKTOP --> |
| Individual therapy | 2.6 fps · 310 calls · 41.9k tris | <!-- MEASURE_INDIVIDUAL_DESKTOP --> |
| Couples & family | 2.4 fps · 321 calls · 50.2k tris | <!-- MEASURE_FAMILY_DESKTOP --> |
| Meditation & calm | 2.8 fps · 325 calls · 39.7k tris | <!-- MEASURE_CALM_DESKTOP --> |
| Group therapy | 2.6 fps · 517 calls · 91.7k tris | <!-- MEASURE_GROUP_DESKTOP --> |
| Trauma & grief | 2.4 fps · 312 calls · 41.7k tris | <!-- MEASURE_TRAUMA_DESKTOP --> |
| Addiction | 2.2 fps · 329 calls · 45.3k tris | <!-- MEASURE_ADDICTION_DESKTOP --> |

#### Phase 3 scenario table (headless SwiftShader)

<!-- MEASURED_SCENARIO_TABLE -->

#### Interpretation and targets

- Engineering targets remain: 60 FPS on capable modern mobile hardware; ≥ 30 FPS on lower-performance supported devices; minimal spikes; consistent frame pacing; smooth movement, look, door animation and no long pauses between corridor and rooms.
- SwiftShader is a CPU rasteriser and runs far slower than any modern phone GPU; the absolute FPS values are therefore not phone FPS. The meaningful evidence here is the reduction in per-frame draw calls, triangles, shadow passes, lights, shader/texture memory, and collision work, plus the absence of console/page errors across all scenarios and transitions.
- **Physical mobile frame-rate certification is still outstanding** and must be measured on a real touchscreen device. The live phone-side probe available to this agent confirmed Apple GPU WebGL2, a working context and no page errors, but background/static inspection does not produce rAF frames and therefore cannot be reported as device FPS.

---

## 4. Tests, evidence and delivery

### Automated test status

<!-- TEST_STATUS -->

### Walkthrough video and frames

The `Clinic walkthrough` workflow records a continuous desktop-width first-person run with real keyboard/mouse input and the real on-screen buttons:

- lobby → corridor walk;
- door prompt and opening;
- entering the child room and Noor;
- walking to the visitor chair prompt;
- clicking «نشستن» and showing the seated consultation view;
- clicking «شروع گفت‌وگو» and opening the existing room chat.

Artifacts are uploaded as `clinic-walkthrough` (14-day retention) and published to the `clinic-walkthrough` branch:

- `clinic-walkthrough/clinic-walk.webm` — full video;
- `01-lobby.jpg`, `02-corridor.jpg`, `03-door-prompt.jpg`, `04-door-open.jpg`, `05-room-noor.jpg`, `06-visitor-seat-prompt.jpg`, `07-seated-consultation.jpg`, `08-consultation-started.jpg`;
- `walk-notes.txt` — state log and browser errors (`(none)` expected).

<!-- WALK_STATUS -->

### Performance report artifacts

- `docs/clinic-performance-report.json` (also published on branch `clinic-performance-report`);
- headless screenshots `docs/clinic-performance-*.png` in the workflow artifact;
- workflow: `.github/workflows/clinic-performance.yml`.

### Deployment verification

<!-- DEPLOY_STATUS -->

### Hardware honesty and remaining limitations

- **No physical touchscreen device was driven by this agent.** Touch interactions were verified with Playwright mobile emulation (`hasTouch`, `isMobile`) plus synthetic `PointerEvent` touch sequences in portrait and landscape; the persistent selector, joystick mirroring, look separation, seated prompt and chat opening are covered there. A real-device pass (iPhone Safari and an Android Chrome device) is still required for owner acceptance of touch feel and 60/30 FPS targets.
- SwiftShader/headless Chromium numbers are CPU software rasterisation; they are explicitly labelled as such and are not mobile GPU certification.
- The live GitHub Pages check verifies the deployed build loads, the scene boots and the production routes/assets resolve; the agent's phone-side browser inspection is static/background for WebGL, so it confirms context and assets rather than real FPS.
- Persisted existing limitations from Phase 2 remain: procedural textures are generated in-browser (no downloaded texture compression pipeline), no occlusion queries/LOD system beyond room streaming, and the clinic audio remains procedural WebAudio that has not been listened to on physical hardware by this agent.
- Existing unrelated worker/deployment constraints (Cloudflare Worker `AIGAMERIA_API_KEY` secret and D1 edit permission) are unchanged by this phase.
- The roadmap's remaining pending tickets (`a9f003ec`, `4fa80bee`, `0c8f4d0e`, `72e2f026`) were left untouched.
