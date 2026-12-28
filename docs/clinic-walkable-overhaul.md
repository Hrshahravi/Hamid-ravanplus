# RavanPlus walkable 3D clinic — implementation report

## 1. Audit and architecture decision

The clinic already existed as one physical building in `src/three/rooms/RoomsScene.tsx`: a
reception lobby (`z = 13…21`), a 42 m corridor (`z = -21…13`), eight rooms with real walls,
windows, furniture, lighting and the shared Noor avatar, plus the premium `ClinicStage` used by
the consultation page. The old experience only moved a scripted camera between five corridor stops
and eight room views, triggered by buttons, and mounted all eight room interiors and point lights
everywhere.

That architecture was kept and extended instead of replaced:

- The continuous world, room geometry, finishes (`finishes.ts`), furnished interiors
  (`interiors.tsx`, `childRoom.tsx`), shared Noor rig (`characters.tsx`) and `ClinicStage` remain
  the visual and asset foundation.
- A new deterministic world model (`clinicWorld.ts`) describes the same walls, door openings,
  partitions, furniture and room bounds as collision and navigation data.
- A plain-TypeScript first-person walker (`clinicPlayer.ts`) owns position, yaw/pitch, velocity,
  gravity, collision, door progress, room detection, footsteps and streaming decisions, so the
  React tree is not re-rendered per frame.
- A thin R3F rig (`PlayerRig.tsx`) drives the camera and room streaming; DOM input and HUD are
  handled outside the canvas (`useClinicInput.ts`, `ClinicHud.tsx`).

## 2. What was implemented

### Stage A — Continuous walkable world and first-person movement

- Experience starts in reception as a first-person walker (`x 0, z 18.6`, standing eye height
  1.62 m, yaw facing the corridor).
- One continuous lobby + corridor + eight-room environment. No page transitions, separate room
  load screens or camera teleports in the user experience.
- Desktop: `WASD`/arrow keys (Shift walks faster), mouse drag look, Pointer Lock on a click,
  `Esc` releases the mouse, `E` or `Enter` interacts with a nearby door.
- Mobile: pointer/touch drag controls with a floating movement stick in the hand-side lower area
  (forward/back/strafe) and a separate look area; one-thumb layout (lower part moves, upper part
  looks) and a hand-side toggle for two-thumb/left/right-handed play.
- Smooth acceleration/deceleration, collision capsule radius 0.30 m, gravity and floor clamp,
  head bob and footstep cadence.
- `touch-action: none`, non-passive `touchmove` prevention and `overscroll-behavior: contain` on
  the scene keep gestures from scrolling or zooming the page.
- Adjustable movement speed (1.25–3.4 m/s) in the controls panel.

### Stage B — Collision, doors, room entry and navigation

- `clinicWorld.ts` builds static collision boxes for corridor walls with real doorway gaps, room
  partitions, outer/entrance/far walls and the lobby, plus circles/boxes for corridor planters,
  lobby furniture and the major furniture in all eight rooms (desks, sofas, armchairs, tables,
  shelving, plants, lamps, the group circle and the play/dollhouse zone).
- Every room has a physical hinged door (`RoomDoor.tsx`): a merged walnut-framed leaf with a
  glazed upper panel, brass lever, kick plate and hinge plates. It swings around the hinge into
  the room, blocks the doorway until mostly open, then clears the opening; the open leaf itself
  is also a collider.
- Approach detection shows a contextual interaction button (Open/Close door with the room name in
  Persian or English) and a subtle pulsing marker at the handle. Tapping the door leaf or the
  prompt, or pressing `E`/`Enter`, toggles it.
- A door closes by itself after the visitor has walked more than 2.6 m away, and can always be
  opened again from either side to return to the corridor.
- Room entry is physical: `roomAtPosition` detects which room the walker is inside, updates the
  room panel/specialist profile, activates that room's lighting and Noor animation and shows the
  “you are in this room” hint. The old corridor next/previous and teleport-to-room buttons are no
  longer used for movement; the room directory cards in 3D mode only open room information
  (`Room details`), and still work as the direct entry/exit control in the 2D accessible fallback.

### Stage C — Visual quality

- Preserved and re-used the premium shared room/ClinicStage language from the previous visual
  overhaul: PBR oak, walnut, travertine, stone, plaster, bronze, felt and fabric finishes,
  procedural normal/roughness maps, crown moulding and lit coves, skirting and AO bands, layered
  windows with mullions and pleated sheer curtains, detailed outdoor sky outlook, recessed
  downlights, warm/cool lighting balance, ACES filmic tone mapping and profile-sized soft shadows.
- New detailed physical doors, brass hardware and a subtle CSS vignette over the rendered view
  add cinematic framing without extra GPU passes.
- Each of the eight rooms keeps its distinct architecture, lighting and furniture identity:
  child/play (timber ceiling, gallery, play zones), assessment (stone, observation glass,
  workstation), individual (walnut, library, consultation desk), family (acoustic felt, parquet,
  sofa suite), calming (stone, floor cushions, pendant), group (felt circle, lit ceiling ring),
  trauma (warm plaster, niche, slats), addiction (living green wall, timber ceiling).
- Existing Noor asset, face, rig, blendshapes, materials, and animation logic are unchanged. She
  is the same shared premium psychologist in every room; entering a room physically activates
  her idle/blink/breathing animation and the room's practical spot, and the room panel shows the
  matching consultant profile and starters. Clinical seating/poses and floor-lift correction are
  retained.

### Stage D — Audio and atmosphere

- Procedural Web Audio soundscape (`clinicAudio.ts`), started on the first gesture and mutable
  from the HUD with a 44 px sound button:
  - quiet corridor/lobby room air (brown-ish filtered noise) and a soft low tone,
  - distinct but subtle filter/tone/gain profile for every one of the eight rooms,
  - synthesised footsteps whose filter and envelope differ for wood, stone and rug, with stereo
    pan alternating left/right and speed-dependent level,
  - synthesised door latch/hinge sweep on opening and closing, panned to the room side and
    attenuated by distance (`distanceAttenuation` / `doorLevel`).
- No audio assets were added and nothing is downloaded; master gain is reduced when muted.

### Stage E — Performance and mobile adaptation

- `roomsToMount` streams interiors: inside a room only that room is mounted; in the corridor the
  nearest room pair is mounted, and the adjacent pair is mounted as the visitor approaches a slot
  boundary; the lobby does not mount room interiors until the visitor walks toward the corridor
  (they then load in the background before arrival). Distant rooms keep only their shell, door,
  window and signage.
- Each door merges all timber boxes into one geometry and all brass hardware into one geometry,
  so eight doors cost a handful of draw calls rather than dozens.
- Existing `QualityWatcher` / `RenderScaleSync` keep adapting DPR/render scale from measured FPS;
  profile shadow maps (2048 high / 1024 balanced / 512 low), balanced shadows, environment
  reflections, detail levels and shadows=false on low/accessible remain.
- Accessible fallback (no WebGL or reduced motion) is preserved as the 2D room list and details
  panel; the hostile GPU-context-loss message remains.
- No new runtime dependency was added.

### Stage F — Verification and deployment

<!-- FINAL-VERIFICATION-START -->
Final verification is recorded after the last code commit (`51583a9`, a test-only change on top of
`ee78740`): type check and unit tests (including the new clinic tests) pass, deployment succeeds,
the clinic measurement workflow passes, the visual-review workflow renders the corridor, all eight
rooms at phone/desktop sizes and the large child-room view with no fallback, and the walkthrough
recorder publishes a real keyboard/mouse walk from the lobby through the corridor and a door into
the child room with Noor visible. All eight final phone room images, the desktop images, the lobby
and corridor views and the walkthrough frames were inspected: every room is distinct and rendered,
Noor is present in every consultation room, the Persian signs and RTL HUD read correctly, doors
swing open on their hinges, and no blank canvas, fallback or page error was reported. The live
browser was also checked independently for the HUD controls sheet and pointer/keyboard state.

#### Automated checks

| Check | Result |
| --- | --- |
| `npm run lint` (tsc — includes the new world/player/audio modules) | PASS at `51583a9` (Deploy build job) |
| `npm test` (adds `clinicPlayer.test.ts`: building mapping, all eight doors, collision, auto-close, gravity, streaming, view poses, surfaces, audio levels) | PASS at `51583a9` (Deploy build job) |
| `npm run build` | PASS at `51583a9` |
| Playwright browser E2E (keyboard walk, door prompt + E, room panel, controls/speed, touch gesture test, existing suites) | PASS at `51583a9` (9m 24s): 95 passed, 2 skipped (screenshot specs are run by the visual-review workflow by design) |
| Visual review (corridor, 8 rooms mobile + desktop, close child) | PASS at `ee78740` (10m 6s); all views rendered, notes `canvases: 1`, all `visit` calls true |
| Clinic walkthrough recording (real keyboard + mouse input, lobby → corridor → door → room) | PASS at `ee78740` (3m 26s); video and storyboard frames published on `clinic-walkthrough` |
| Clinic performance workflow (lobby, corridor, 8 rooms × phone/desktop) | PASS at `ee78740` (4m 50s); numbers below are from the identical-scene `5ed02bb` run |
| Live GitHub Pages browser verification | PASS at `5ed02bb`/`ee78740`: controls sheet no longer overlaps the top-right buttons; `state()` returns `layout:'one'`, `speed:3`; sound toggle works; one canvas renders at 1214×510 desktop and 359×543 phone |
| Deploy to GitHub Pages | PASS at `51583a9` (11s) |
| Physical iPhone/Android FPS | Not measured: the browser foreground request was asked twice over five minutes but the app was not opened; the static-mode Apple GPU probe booted the scene (canvas 502×760 at DPR 2, balanced profile/pixel ratio 1.4, no errors) but rAF did not fire; see blockers |

#### Measurements (headless software WebGL, GitHub Actions SwiftShader — not physical devices)

Measured by `scripts/measureClinicPerformance.mjs` at `5ed02bb` (the last code change before
`ee78740` only compacts the controls sheet), phone viewport 390×844 DPR 2 and desktop 1280×800
DPR 1. The adaptive watcher settles on `low` on the software renderer except the first lobby
window, so these are software-renderer results, not on-device targets.

| View | Phone FPS | Phone calls / triangles | Desktop FPS | Desktop calls / triangles |
| --- | --- | --- | --- | --- |
| Lobby (start, deferred room streaming) | 2.3 (balanced start) | 857 / 56,700 | 2.6 | 964 / 67,560 |
| Corridor | 4.7 | 560 / 35,636 | 2.4 | 679 / 42,652 |
| Child & adolescent | 1.1 (first GLB warm-up) | 467 / 73,331 | 0.4 (first warm-up) | 815 / 104,261 |
| Psychological assessment | 4.2 | 216 / 31,098 | 2.0 | 297 / 37,276 |
| Individual psychotherapy | 4.4 | 243 / 35,416 | 2.6 | 310 / 41,932 |
| Couples & family | 4.0 | 230 / 36,686 | 2.4 | 321 / 50,196 |
| Meditation & calming | 4.9 | 215 / 28,488 | 2.8 | 325 / 39,728 |
| Group therapy | 3.9 | 417 / 73,470 | 2.6 | 517 / 91,746 |
| Trauma & grief | 3.8 | 226 / 35,234 | 2.4 | 312 / 41,730 |
| Addiction | 3.8 | 236 / 33,722 | 2.2 | 329 / 45,308 |

Initial load to the scene selector in the phone run: **2,797 ms** (software runner). Lobby draw
calls dropped from 1,563 to 964 on desktop and 980 to 857 on phone after deferring room interiors
until the visitor walks toward the corridor; corridor draw calls dropped from about 1,955 in the
original room scene to 560 phone / 679 desktop. Canvas textures grow from 27 to 124 as rooms are
visited (shared procedural materials cached; not leaked per-frame). The child room's first visit
is slower while Noor's GLB and shaders compile; adjacent room streaming pre-loads it in normal
walking.
<!-- FINAL-VERIFICATION-END -->


## 3. Files added / changed

Added:

- `src/three/rooms/clinicWorld.ts` — building/world collision data, door geography, room/lobby
  detection, surface/audio profiles, streaming selector and diagnostic camera poses.
- `src/three/rooms/clinicPlayer.ts` — deterministic first-person player, gravity, acceleration,
  collision resolution, door state/timers, footsteps and room transitions.
- `src/three/rooms/PlayerRig.tsx` — R3F frame loop: camera pose/FOV, streaming status, event
  forwarding.
- `src/three/rooms/RoomDoor.tsx` — merged-geometry hinged door, tap target and proximity marker.
- `src/three/rooms/ClinicHud.tsx` — RTL-aware HUD: place, controls panel, speed, layout/hand,
  sound toggle, mobile pad hint, contextual door prompt.
- `src/three/rooms/useClinicInput.ts` — Pointer Events / touch / keyboard / pointer-lock input.
- `src/three/rooms/clinicAudio.ts` — procedural Web Audio soundscape.
- `src/three/rooms/clinicPlayer.test.ts` — unit tests for world mapping, all doors, collision,
  auto-close, gravity, streaming, surfaces and audio attenuation.
- `scripts/recordClinicWalk.mjs` and `.github/workflows/clinic-walkthrough.yml` — real-input
  walkthrough recorder and publisher.
- `e2e/clinic-walk.spec.ts` — browser contract for walking, door prompt/open, room panel,
  controls/speed and touch pointer-gesture controls.

Changed:

- `src/three/rooms/RoomsScene.tsx` — player rig, streaming, new doors, HUD/input wiring,
  diagnostic `window.__RAVANPLUS_CLINIC__` API, cinematic vignette; old scripted camera removed
  from the scene.
- `src/components/RoomsExperience.tsx` — walking copy, physical-room state, 3D room details
  behavior, accessible fallback preserved.
- `scripts/measureClinicPerformance.mjs` — measures lobby, corridor and all eight rooms through
  the new room hook.
- `e2e/visual-review.spec.ts`, `e2e/screenshots.spec.ts` — drive the new clinic pose/visit API.
- `package.json` — adds the new unit test file to the existing `npm test` list.

No existing API integration, chat logic, booking logic, directory, voice, vault or language
storage key was changed.

## 4. Before-and-after screenshots

Baseline images from before this transformation are in `/scratchpad/baseline-*.png` (and the
previous walkable-overhaul images are `/scratchpad/vr-*.png`). New first-person renders from the
visual-review workflow are published on the `visual-review` branch (`00-corridor-lobby.png`,
`01-corridor-stop-1.png` … `04`, `room-<id>.png`, `desktop-<id>.png`, `close-child-adolescent.png`).
The gameplay walkthrough frames and video are published on the `clinic-walkthrough` branch
(`clinic-walkthrough/clinic-walk.webm`, `01-lobby.jpg`, `02-corridor.jpg`, `03-door-prompt.jpg`,
`04-door-open.jpg`, `05-room-noor.jpg`, `walk-notes.txt`).

## 5. Incomplete work and blockers (honest list)

- **Physical-device performance:** the CI runner uses headless Chromium with software WebGL
  (SwiftShader); those FPS numbers are not a physical iPhone/Android measurement. A foreground
  request to measure FPS on this iPhone was sent twice over five minutes but the app was not
  brought on screen, so only the software-renderer and live DOM/browser checks could be recorded.
  The adaptive quality path and mobile/desktop software measurements are recorded, but the
  60 FPS desktop / 30–60 FPS mobile target has not been device-certified, and no physical Android
  device was available in this environment.
- **Realism ceiling:** this is a procedural, browser-friendly PBR scene with baked AO bands,
  environment lighting and profile shadows — not Lumen/UE5 path tracing. External photogrammetry
  assets were not added because no new binary assets or dependencies were requested.
- **Texture compression:** the 3D room textures are procedural canvas textures generated at
  runtime (and the existing Noor KTX2/Meshopt pipeline is untouched); no new texture-compression
  pipeline was added for them.
- **Culling:** Three.js frustum culling plus proximity/streaming culling is used; there is no
  occlusion-query or LOD system.
- **Noor gaze/greeting:** her existing shared asset, rig, facial targets, idle/blink/breathing and
  room poses are preserved and activate on entry; a new player-tracking gaze/voice greeting was
  not added.
- **Audio verification:** the Web Audio graph and attenuation helpers are unit-tested and wired,
  but no acoustic listening test or physical-device audio test was possible here.
- **Playwright synthetic click fallback:** in headless CI Playwright's pointer actionability
  reported the controls sheet as covered while the live browser's `elementFromPoint` and real
  click on the same sheet succeeded; the browser test uses a DOM-click fallback for that one
  layout button while keeping real pointer/keyboard/touch-gesture checks.
- **Other existing pending roadmap items** (voice picker, profile-to-room action, booking
  calendar, weekly review) are untouched.
- The Central AI Gateway / Worker runtime blockers from the earlier environment (missing
  `AIGAMERIA_API_KEY` secret, `/health` `ai:false, gateway:false`, missing D1:Edit) are unrelated
  and remain unchanged.

## 6. Commits, branches and deployment

- `a20c75f` — walkable first-person clinic: world/collision model, player, doors, streaming, audio, HUD and input
- `94ff28a` — fix keyboard handler (`document.activeElement`)
- `43bddac` — keep the controls panel inside the scene; add the walkthrough recorder workflow
- `f8352ad` — touch-control browser test, cinematic vignette, reliable walkthrough capture and room-details wording
- `5ed02bb` — anchor the controls sheet with inline geometry and defer lobby room streaming
- `ee78740` — compact the controls sheet and use stable layout test ids
- `51583a9` — make the controls-sheet layout click robust in headless CI (test-only)
- Report commit: the commit that adds this file
- Visual review pictures: `visual-review` branch (latest commit after the `ee78740` render)
- Gameplay recording and storyboard frames: `clinic-walkthrough` branch (`clinic-walkthrough/clinic-walk.webm`, `01-lobby.jpg` … `05-room-noor.jpg`, `walk-notes.txt`)

Live site: https://hrshahravi.github.io/Hamid-ravanplus/  
Rooms route: https://hrshahravi.github.io/Hamid-ravanplus/#/rooms  
Worker: https://ravanplus-chat.hrshahravi.workers.dev
