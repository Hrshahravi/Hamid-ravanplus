# RavanPlus psychologist avatar — visual inspection

The shared psychologist is one woman across the chat, the consultation page and
all eight clinic rooms.

## The premium asset (current)

- Model: **Microsoft Rocketbox — Business_Female_01**.
- Repository: https://github.com/microsoft/Microsoft-Rocketbox
- FBX: `Assets/Avatars/Professions/Business_Female_01/Export/Business_Female_01_facial.fbx`
  (2,190,000 bytes) with the seven `Textures/f014_*.tga` maps.
- License: **MIT** — https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE
  Commercial use, modification and redistribution are permitted with the
  licence notice.
- Built by: `scripts/buildPremiumAvatar.py`
  (`.github/workflows/premium-avatar-build.yml`), which selects the ARKit
  shapes and the five Persian viseme shapes, sets the PBR materials, normalizes
  the rig to 1.70 m with the feet on the floor, and exports the raw GLB. The
  workflow then compresses it with `gltf-transform`:
  - `resize` → 1024 maps for the lite LOD;
  - `etc1s` → KTX2/Basis textures;
  - `meshopt` → Meshopt geometry compression.
- Delivered files:
  - `public/models/ravanplus-noor-lite.glb` — **1,055,412 bytes**; 1024 KTX2
    maps. This loads first on every device and is under the 15 MB initial
    target.
  - `public/models/ravanplus-noor-hd.glb` — **3,362,044 bytes**; 2048 KTX2
    maps. This loads progressively on balanced/high devices.
- Geometry and rig: 4,822 vertices, 8,966 polygons, one mesh with three
  material primitives (`f014_body`, `f014_head`, `f014_opacity` for hair and
  eyelashes), **80 joints** (body, face and four fingers with three segments
  on each hand), seven KTX2 textures, no animation clips. The GLB extensions
  are `EXT_meshopt_compression`, `KHR_mesh_quantization`, `KHR_texture_basisu`
  and `KHR_materials_specular`.
- Facial range: **57 real morph targets** per primitive — 52 ARKit blendshapes
  (`AK_01_BrowDownLeft` … `AK_52_TongueOut`) and five Persian visemes
  (`AA_VI_10_aa`, `AA_VI_11_E`, `AA_VI_12_I`, `AA_VI_13_O`, `AA_VI_14_U`).
- Independent inspection: `docs/premium-avatar-audit.json` and
  `docs/premium-avatar-build-report.json` record the FBX contents, the kept
  shapes, the normalized bounds (0–1.70 m) and the image sizes. The binary
  files themselves are checked by
  `src/three/avatar/psychologistAsset.test.ts`.

## What was seen

The visual remediation pass (`docs/noor-visual-upgrade.md`) replaced the old
flat beige showroom stage with a real clinic room set, real scale, IBL and
cinematic lighting, and captured face/full-body/room studies at 2x phone
density and desktop size:
- an adult woman in a black tailored business suit over a white shirt, with
  her hair tied back, realistic skin texture, brown eyes, brows and lips, in a
  complete clinic interior (window, shelf, slat wall, console, lamps, ficus,
  rug and artwork);
- relaxed arms and natural head/blink/breathing motion on the chat and
  consultation stages, and seated/breathed/blinking in all eight clinic rooms;
- face close-up, full body, phone and desktop views in `visual-review-ci/noor-v2-*.png`.

The earlier pictures (`visual-review-ci/premium-*.png`, `room-*.png`,
`docs/avatar-preview-*.png`) are kept for comparison as the previous
implementations.

## Facial movement

The premium rig does not use CPU vertex deformation. `ConsultantAvatar` reads
the GLB's real dictionary and drives the actual morph targets:
- `AA_VI_10_aa` … `AA_VI_14_U` follow the Persian viseme from
  `useSpeechVoice` (browser character boundary or the answer's letter clock),
  with a small `AK_25_JawOpen` component under speech and `AK_32_MouthFunnel` /
  `AK_38_MouthPucker` for rounded vowels.
- `AK_09_EyeBlinkLeft` and `AK_10_EyeBlinkRight` close the eyes on a natural,
  irregular blink clock.
- `AK_11`–`AK_18` provide eye gaze: forward with a slow drift, up while
  thinking, on the speaker while listening.
- `AK_44`/`AK_45` smile gently when idle/listening, softer while speaking;
  `AK_03`, `AK_01`/`AK_02`, `AK_04`/`AK_05`, `AK_07`/`AK_08`, `AK_21`/`AK_22`
  and `AK_36`/`AK_37` shape the brows, cheeks, eyes and pressed lips for the
  listening, thinking and speaking states.
- The head, neck and arms are posed on the rig's own bones for subtle motion.

The previous production avatar (`public/models/ravanplus-clinician.glb`, CC0
Grab3D “Casual Woman”, 13,013,836 bytes) is still bundled as the fallback. It
has no facial blendshapes, so only that fallback path uses the three
head-vertex targets (`mouthOpen`, `smile`, `blink`) built at load. The previous
Mint-built `ravanplus-psychologist.glb` and Mixamo `psychologist.glb` remain as
history and are not loaded.

## Mobile behaviour

- **Progressive loading:** the lite GLB loads first; the HD GLB starts after
  the lite rig is mounted and replaces it through
  `subscribePsychologistUpgrade` when ready. A failed premium load falls back
  to the previous avatar; a failed asset shows the still card.
- **Compression:** Meshopt for geometry and KTX2/Basis for textures. The
  KTX2 transcoder is served from `public/basis/`; the loader sets
  `MeshoptDecoder` and `KTX2Loader`.
- **Adaptive resolution:** `QualitySync` measures two-second FPS windows and
  changes the live renderer's pixel ratio with the existing low/balanced/high
  presets, with the same hysteresis as the sanctuary.
- **GPU cleanup:** the shared asset is reference-counted; the last unmount
  disposes its geometries, materials and textures, and each clone disposes its
  own skeleton texture.
- **Fallback:** reduced motion, missing WebGL or a failed asset shows the
  still card, without mounting a canvas.

## Honest limits

- Rocketbox is a real-time research avatar: game-ready topology with 2048
  source textures, not a film-grade high-poly sculpt or a MetaHuman scan. Its
  realistic appearance comes from the high-resolution PBR maps and the ARKit
  face set. It is a hand-built Rocketbox character under MIT, not a generic
  downloaded placeholder.
- The delivered GLBs have no keyframed body clips; the subtle motion is driven
  in Three.js, while all facial movement uses the real ARKit/viseme morph
  targets.
- Physical iPhone Safari, iPad Safari and Android Chrome testing was not
  possible in this environment. The automated checks run in Chromium at phone
  and desktop viewports; the visual review uses headless software WebGL. The
  performance report, when present, is an automated headless measurement and
  is labelled as such.
- The 4,822-vertex body is intentionally light for phones; the facial detail
  and clothing read through the 1024/2048 KTX2 textures and normal maps.
