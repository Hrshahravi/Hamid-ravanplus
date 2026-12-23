# RavanPlus psychologist avatar — visual inspection

The shared psychologist is one woman across the chat, the consultation page and
all eight clinic rooms.

## The GLB

- File: `public/models/ravanplus-clinician.glb` — 13,013,836 bytes
  (12.41 MiB), copied byte for byte from the download.
- Source: Grab3D “Casual Woman” / `woman-rigged.glb`
  - Page: https://grab3d.com/models/characters/woman/
  - Download: https://grab3d.com/dl/woman-rigged/woman-rigged.glb
  - Manifest: https://grab3d.com/dl/woman-rigged/manifest.json
  - License: CC0 1.0 Universal — https://grab3d.com/dl/woman/LICENSE.txt
  - AI disclosure: the page says the base mesh and textures were generated with
    Meshy and then cleaned, scaled, textured and checked in Blender.
- Geometry: 242,433 triangles, 171,151 vertices, one mesh (`char1`), one
  material (`Material_1`), three JPEG images (360,883, 521,170 and 222,261
  bytes), 2048-pixel textures, real-world size 0.905 × 0.368 × 1.700 m.
- Rig: 54 joints (24 body joints plus 30 finger bones) and two clips, `walk`
  and `run`, each 162 channels.
- No facial morph targets are stored in the file — the manifest says nothing
  about blendshapes. The file itself was inspected independently before any
  Three.js scene loaded it: the JSON chunk reports `meshes with morphs 0`,
  `morph targets 0`, joints 54, animations `walk, run`.

## What was seen

The figure was opened in the repository's temporary viewer on the preview:
wavy auburn hair, gold earrings, an orange tailored blazer over a white top,
navy wide-leg trousers and white sneakers; both hands with separate fingers are
visible, and the face has large brown eyes and a closed lip shape. It is a
high-quality realistic-styled character, not a MetaHuman/scan-photoreal human.

## Facial movement

Because the GLB has no blendshapes, `src/three/avatar/psychologist.ts` builds
three relative morph targets from the head's own vertices on load:
`mouthOpen`, `smile` and `blink`. The `mouthOpen` target is scaled by the
existing Persian viseme (`aa`, `E`, `I`, `O`, `U`, `rest`) from
`useSpeechVoice`; the same hook drives both the chat page and the consultation
page. The room scenes use the same GLB and the same rig, posed by their own
chair/desk seat, without the mouth target.

## Pictures

- Before (old Mint-built assistant): `docs/avatar-preview-front.png` and
  `docs/avatar-preview-portrait.png` — white blouse, black trousers, 19,840
  triangles; the file the pages loaded before this change.
- After (shared Grab3D Noor, final visual review):
  - `visual-review-ci/chat-hologram-desktop-1440.png` — chat page desktop,
    Noor in the clinic, no stretched face and no spike after the skinning fix.
  - `visual-review-ci/chat-hologram-mobile-390.png` and
    `visual-review-ci/chat-mobile-390.png` — the phone chat page.
  - `visual-review-ci/room-individual-therapy.png`,
    `visual-review-ci/room-child-adolescent.png` and
    `visual-review-ci/close-child-adolescent.png` — the same Noor in the
    clinic rooms.
  - The remaining `visual-review-ci/room-*.png` pictures are the other six
    rooms from the same visual-review run.

## Honest limits

- The source is AI-assisted and realistic-styled, not a bespoke or photoreal
  scan. The browser previews are evidence of what the asset looks like; the
  visual inspection above is from the preview viewer, not a claim of a studio
  scan.
- The runtime mouth, smile and blink targets are generated from a head-vertex
  box. They are an approximation made for this app, not artist-authored
  blendshapes; they were not yet verified on a physical phone or with real
  microphone/voice output.
- The file is 13 MB and 242k triangles with no Draco/Meshopt compression.
  Lazy loading, the quality profile and the still-card fallback are in place,
  but low-end mobile frame rate was not measured on a physical device.
- The old Mint-built `public/models/ravanplus-psychologist.glb` and the old
  Mixamo `public/models/psychologist.glb` remain in the repository as earlier
  assets; the current pages no longer load them.
