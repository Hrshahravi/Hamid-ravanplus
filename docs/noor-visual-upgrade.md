# Noor visual upgrade — diagnosis, architecture and acceptance

## 1. Technical diagnosis of the implementation that looked poor

Inspected live and in the repository viewer (`public/noor-viewer.html`), not
only in build logs:

- **The chat and consultation stage was a beige showroom box.** `ClinicRoom` in
  `src/three/consult/ConsultantAvatar.tsx` was five flat planes (beige plaster
  wall, brown plane floor, one blank wainscot, a white plane as a window and a
  primitive cone lamp/plant) with no textures, baseboards, furniture, artwork
  or real daylight. It was lit by one ambient light, one hemisphere light and
  two point lights, with **no environment map, no shadows and no tone-mapping
  adjustment**. The previous screenshot was therefore an empty tan box with a
  small figure in it.
- **Wrong scale and camera.** The clone was squeezed to `1.12 m` and shifted
  down by `0.3 m`, with a fixed 34° camera at z = 2.1/2.2 and a 170 px mobile
  chat stage. Noor occupied a small strip of the frame and most of the image
  was blank wall.
- **Material setup flattened the asset.** All three Rocketbox materials were
  forced to metallic 0 and roughness 0.58 (body and head alike), so the wool
  suit rendered like latex and skin had one uniform sheen. Hair used sorted
  transparency (`transparent: true, depthWrite: false`) which is unstable on
  mobile. The GLB's vertex colours are all white (checked in the viewer), so
  they were harmless, but the 1024 lite maps were what rendered in the first
  screenshots because the screenshot test only waited for lite readiness.
- **The model was blamed for a presentation failure.** The HDR close-up from
  the viewer shows the Rocketbox asset itself has detailed skin pores, lips,
  brown irises with catchlights, eyeliner, earring and a normal-mapped suit. It
  is a 2014-era game-ready research character (4,822 vertices, 8,966 polygons,
  hair as alpha cards), not a MetaHuman-grade sculpt — but the screenshots that
  failed did not show its face at all: they showed a tiny, low-resolution
  figure in a flat beige room.
- **Rooms had the right concept but a distant, empty camera.** The rooms
  already owned furniture and finishes, but the camera stood 6.6 m from Noor
  with a wide lens (fov 60° portrait), so she was a small figure in a large
  room. The character had only a head sway and no blinking or breathing in the
  rooms, and the chat avatar had one sine-wave sway, one arm rotation and a
  fixed-width blink twitch.
- **The asset pipeline left the source maps under-used.** Rocketbox ships
  colour, normal and specular maps; the build kept colour/normal and set
  constants for roughness, so cloth, skin, hair and eyes could not read
  differently. The 2048 HD GLB existed (3.36 MB) but was only used after a
  progressive swap.

## 2. Asset evaluation

The requirement was a substantially more realistic adult female with detailed
skin, eyes, hair, facial proportions, natural expressions, clear commercial
rights, browser/mobile weight and the existing Persian viseme lip-sync.

| Candidate | Source / licence | Strengths | Limits for this app |
| --- | --- | --- | --- |
| **Microsoft Rocketbox `Business_Female_01`** | https://github.com/microsoft/Microsoft-Rocketbox — **MIT** | Verified commercial rights; 80-joint body/face/finger rig; **52 ARKit blendshapes + 5 Persian visemes** already wired and tested; real skin/normal maps and realistic adult female face at close range; WebGL-friendly size (1.05 MB lite / 3.36 MB HD) | Game-res 4.8k verts, hair as alpha cards, no keyframed body clips; not a film-grade sculpt. Kept as the current production base and treated as a temporary model tier, not final AAA. |
| Renderpeople free rigged people | https://renderpeople.com/free-3d-people/ — free commercial use, no account | Photogrammetry scans (10–15k poly, 4k/8k PBR, gloss/normal/alpha), very realistic body and clothing | Rigged skeleton has **no documented 52-blendshape/viseme face set**; adding Persian visemes would require a new face rig, and 8k maps need heavy downscaling; no ready browser GLB. Evaluated as a future body/face source, not adopted now. |
| HumanForge / MakeHuman CC0 humans | https://github.com/abdulrehman043/humanforge — code MIT, assets **CC0 1.0** (`LICENSE.ASSETS.md`) | 26.7k-tri body, separate eyes/lashes/teeth/tongue, ARKit blendshapes, many CC0 hair/suit options, ~3 MB exported GLB | Hair is 2014–2021 alpha-card meshes, no `AA_VI_*` Persian viseme set, needs runtime package assembly/export pipeline; face style is uncanny at close range. Good next candidate for a static exported GLB, not a drop-in replacement yet. |
| Ready Player Me | readyplayer.me | Stylised-realistic full body, ARKit + Oculus visemes | Account/API-bound avatars; `models.readyplayer.me` did not resolve from the build environment; stylised proportions are less realistic than Rocketbox close-up. |
| MetaHuman (Epic) | Unreal Engine / MetaHuman | True AAA face/skin/eyes/hair, ARKit 52 | Requires Unreal Engine + MetaHuman assets and a paid/large export path (e.g. open MetaHuman→GLB pipelines); cannot be produced or legally redistributed as a committed GLB in this automated environment, and the textures are far above the 15 MB mobile budget without a new KTX2 pipeline. Recommended future upgrade path: export a MetaHuman GLB with the same 52 ARKit names, add the five `AA_VI_*` shapes in Blender, run the existing compression workflow and drop it in as `ravanplus-noor-*.glb`. |
| Blender Studio Rain | https://studio.blender.org/characters/rain/ — CC-BY | High-quality stylised character, Blender rig | Stylised, not photoreal; CloudRig facial controls are not ARKit blendshapes/visemes and need rebuild + attribution; not adopted. |

**Decision.** Rocketbox (MIT) remains the shipped production model for this
round, but the visual failure was fixed at every layer around it and the model
itself is presented at real metres, with its HD maps, corrected PBR materials,
real shadows/reflections and close framing. The loader keeps the same
`PsychologistAsset` contract (`52 AK_* + AA_VI_10..14`), so a future
MetaHuman/HumanForge GLB can replace the files without changing the app; the
previous lite/HD and Grab3D fallback stay in the repository.

## 3. What was built

### Clinic stage (`src/three/consult/ClinicStage.tsx`)

- A real room set on the chat and consultation pages, assembled from the same
  clinic finishes as the eight rooms (`finishes.ts`): warm plaster wall and
  microcement wainscot, parquet floor, window with sky view, frame, mullions,
  marble sill, rail and linen curtains; floating walnut shelf with books,
  ceramics and trailing leaves; walnut slat feature wall with brass reveal;
  framed artwork; marble-topped walnut console with vase and lit table lamp;
  floor lamp; ficus with thin leaves; hand-knotted rug and baked contact
  shadows.
- **Performance-aware construction:** all static stage pieces are merged into
  one mesh per material (around 15 draw calls instead of ~80) and the plant's
  leaves are a single `InstancedMesh`. Small prop details use lightweight
  `MeshStandardMaterial` with the shared clinic textures; scene objects are
  disposed on unmount.
- **Stage environment:** `studioEnvironment()` (equirect IBL, intensity 0.55)
  is applied on the `high` profile only; balanced/low use the direct lights and
  keep the mobile fill rate. ACES filmic tone mapping is fixed at exposure
  1.08.
- **Cinematic but mobile-aware lighting:** warm key directional light, ambient
  and hemisphere fill, with painted lamp glows and contact shadow planes.
  Real shadow maps and MSAA are kept off balanced/low (they cost more on a
  phone than the stage itself); there is no post-processing pass.

### Camera and framing (`ConsultantAvatar.tsx`)

- Noor is placed at **1.70 m real scale with feet on the floor**, no longer
  squeezed into a showroom prop.
- Framing presets adapt to stage aspect: close head-and-shoulders on the wide
  mobile chat strip, waist-up on the portrait consultation stage, and a
  full-body composition with the whole room. No empty wall dominates.
- `?noor=face` and `?noor=full` are inspection framings of the same live
  stage; they are used by the acceptance screenshot test, not a mockup.
- Chat stage grew from 170/260 px to 230/320 px; consultation from
  300/380/460 px to 340/430/520 px. A subtle CSS vignette frames the stage.
- The stage uses the shared quality DPR (`0.85×` at 1x on balanced, capped at
  `1.4×` on 2x/3x phones; `1.75×` high; low reduced to `0.82×` of its base) so
  the frame-rate watcher can keep the stage smooth.

### PBR materials (`src/three/avatar/psychologist.ts`)

- Premium GLTF physical materials (KHR_materials_specular/clearcoat) are
  converted to lighter `MeshStandardMaterial` instances with the same maps:
  - body/suit: roughness 0.84, normalScale 1.15, envMapIntensity 0.85 (matte
    wool instead of latex);
  - head/skin: roughness 0.52, normalScale 1.45, envMapIntensity 1.05
    (controlled sheen, stronger skin texture and eye catchlights);
  - hair/lashes: alpha-cut cards (`transparent: false`, `alphaTest: 0.34`,
    `depthWrite: true`, double-sided), roughness 0.88.
- **Morph-target pruning:** only the 29 shapes the app drives are kept in the
  runtime rig (blink, gaze, brows, cheeks, eye-wide, mouth press, jaw, lips,
  smile and five Persian visemes) out of the GLB's 57; the full GLB files are
  unchanged, and the binary asset test still inspects all 57.
- HD 2048 KTX2 maps still load progressively after lite; acceptance pictures
  wait for level `hd`. The Grab3D fallback path is untouched.

### Natural motion

- Chat/consult: breathing in spine/neck/clavicles, state-aware head/neck
  yaw-pitch-roll (listening nods, thinking tilt, speaking emphasis), smooth
  two-phase blink with occasional double blinks, eye saccades that return to
  the speaker, cheeks/brows/eye-wide/listening and thinking expressions, jaw
  and Persian viseme shapes (`AA_VI_10..14`) with funnel/pucker, and relaxed
  shoulder/forearm/hand micro-movement.
- All eight rooms: the therapist now breathes through the spine and blinks and
  smiles through her real `EyeBlink`/`Smile` morph targets instead of being a
  statue; the previous head movement and seated pose are kept.

### Rooms

- Closer, lower room cameras (`4.35 m` inside the room, fov 54/50/46 instead
  of `4.05 m` and 60/55/49; child room 3.75 m and fov 63) so Noor and the
  room's own furniture fill the frame with far less empty wall/floor.
- Exposure raised slightly to 1.02; the existing per-room furniture, finishes
  and studio environment are kept, and the assessment-room monitor offset from
  the previous fix still keeps Noor visible from the doorway.

### Acceptance screenshots

`e2e/chat-visual.spec.ts` (run by `.github/workflows/chat-visual.yml`) now
captures the live stage at a 2x phone device scale and waits for HD:
`chat-face-mobile-390.png`, `chat-full-mobile-390.png`,
`chat-consult-mobile-390.png`, `chat-hologram-mobile-390.png`, and the same
desktop views at 1440×900. `e2e/visual-review.spec.ts` captures all eight rooms
at phone size and all eight rooms at 1280×800 desktop size.

## 4. Visual acceptance record

Final pictures are committed in `visual-review-ci/` after the passing
workflow runs:

- Face close-up (phone 2x): `visual-review-ci/noor-v2-face-mobile.png`
- Face close-up (desktop): `visual-review-ci/noor-v2-face-desktop.png`
- Full body in the clinic (phone/desktop):
  `visual-review-ci/noor-v2-full-mobile.png`,
  `visual-review-ci/noor-v2-full-desktop.png`
- Chat and consultation: `visual-review-ci/noor-v2-chat-mobile.png`,
  `noor-v2-chat-desktop.png`, `noor-v2-consult-mobile.png`,
  `noor-v2-consult-desktop.png`
- All eight rooms, phone and desktop:
  `visual-review-ci/noor-v2-room-<id>-mobile.png` / `-desktop.png`

The 2x phone shots (716×558 face/chat/full, 716×830 consult) and 844×738
desktop shots show the clinic window, shelf, slat wall, console, lamps, plant
and artwork around Noor, with her face, eyes, lips and suit readable at close
range. The desktop shots hide only the sticky app bar while cropping the stage
element; the page screenshots keep the real chrome.

Automated performance after the fixes (`docs/noor-performance-report.json`,
headless Chromium/SwiftShader, not physical devices):

| Page | FPS | Avg / p95 ms | Canvas |
| --- | ---: | --- | --- |
| Chat mobile 390×844 | **41.2** | 24.5 / 33.4 | 332×230 |
| Chat desktop 1280×800 | **31.6** | 32.1 / 33.4 | 258×224 |
| Consult mobile 390×844 | **36.4** | 27.7 / 50 | 332×340 |

The temporary regression to 6.8 FPS (shadow maps + MSAA + physical shaders +
five lights) was traced and reduced by merging the stage, dropping MSAA and
shadow maps on balanced, converting to standard shaders, pruning unused morph
targets and lowering the low-profile DPR.

## 5. Honest limits

- The shipped character is still the Rocketbox MIT rig, not a MetaHuman scan;
  its face and clothing read through the 1024/2048 KTX2 maps and the game-res
  topology (hair is alpha-cut cards). A MetaHuman/HumanForge asset can replace
  it through the same GLB contract when a licensed, ARKit+viseme export is
  available.
- No keyframed body clips exist in the GLB; body motion is procedural, subtle
  and bounded to the rig's own bones.
- Chat/consult real-time shadow maps are replaced by baked contact shadows and
  IBL on high; the clinic rooms keep their own real-time lighting. Physical
  iPhone Safari, iPad Safari and Android Chrome were not available in this
  environment, so their real thermal/FPS and camera-permission behaviour
  remains to be confirmed on devices.
- No new roadmap tickets were implemented or changed.
