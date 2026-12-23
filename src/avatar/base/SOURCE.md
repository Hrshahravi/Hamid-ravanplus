# Avatar base source

- Model: Realistic Young Woman
- Page: https://mint.gg/free-3d-models/realistic-young-woman
- GLB: https://mint.gg/free-3d-models/download/realistic-young-woman.glb
- License: CC0 1.0 Universal (public domain; commercial use allowed, no attribution required)
- Created: 3 December 2026, generated with Mint Modeler
- Mesh: 19,840 triangles, one static mesh, 1.3 MB
- Downloaded for RavanPlus on 2026-12-21

The base is static (no skeleton and no blendshapes). `scripts/buildAvatar.py`
builds the RavanPlus avatar from it: a new armature, automatic skin weights,
new facial blendshapes (`blink`, `mouth_open`, `smile`, `viseme_aa`, `viseme_E`,
`viseme_I`, `viseme_O`, `viseme_U`), a newly modelled two-part clinic badge
and the inspection renders. The generated file is
`public/models/ravanplus-psychologist.glb`.

The old Mixamo woman in `public/models/psychologist.glb` and the Mint-built
`public/models/ravanplus-psychologist.glb` remain in the repository as earlier
assets; the current pages no longer load them.

## Premium Noor — Microsoft Rocketbox Business_Female_01

- Source repository: https://github.com/microsoft/Microsoft-Rocketbox
- FBX: `Assets/Avatars/Professions/Business_Female_01/Export/Business_Female_01_facial.fbx`
- Textures: `Assets/Avatars/Professions/Business_Female_01/Textures/f014_*.tga`
  (seven 2048 px maps).
- License: MIT — https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE
- Audit: `docs/premium-avatar-audit.json`; build report:
  `docs/premium-avatar-build-report.json`.
- Built by `scripts/buildPremiumAvatar.py` and
  `.github/workflows/premium-avatar-build.yml`: keeps the 52 ARKit shapes and
  five Persian visemes, sets the PBR materials, normalizes to 1.70 m, then
  compresses with `gltf-transform` (`resize`, `etc1s`, `meshopt`).
- Delivered LODs:
  - `public/models/ravanplus-noor-lite.glb` — 1,055,412 bytes, 1024 KTX2 maps;
  - `public/models/ravanplus-noor-hd.glb` — 3,362,044 bytes, 2048 KTX2 maps.
- Rig and mesh: 80 joints, 57 morph targets per primitive, 4,822 vertices,
  8,966 polygons, 3 materials, 7 KTX2 textures, Meshopt + KTX2/Basis.
- `public/models/ravanplus-clinician.glb` (CC0 Grab3D) remains the fallback.

## Fallback psychologist — Grab3D Casual Woman (CC0)

- File: `public/models/ravanplus-clinician.glb` — 13,013,836 bytes.
- Model: Grab3D “Casual Woman” / `woman-rigged.glb`.
- Page: https://grab3d.com/models/characters/woman/
- GLB: https://grab3d.com/dl/woman-rigged/woman-rigged.glb
- Manifest: https://grab3d.com/dl/woman-rigged/manifest.json
- License: CC0 1.0 Universal — https://grab3d.com/dl/woman/LICENSE.txt
- Disclosure: AI-assisted (base mesh and textures generated with Meshy, then
  cleaned, scaled, textured and rigged in Blender; 24 humanoid bones plus 30
  finger bones, `walk` and `run` clips).
- Size: 242,433 triangles, 171,151 vertices, 54 joints, 3 JPEG images,
  1 material, dimensions 0.905 × 0.368 × 1.700 m.
- Facial movement is not in the file: the app builds `mouthOpen`, `smile` and
  `blink` morph targets from the head's own vertices in
  `src/three/avatar/psychologist.ts`.

The old `scripts/buildAvatar.py` workflow still builds
`public/models/ravanplus-psychologist.glb`; it is kept for history, and no
current page loads it.
