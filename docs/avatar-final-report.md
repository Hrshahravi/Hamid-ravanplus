# RavanPlus — one female clinic psychologist: final report

## Result

One shared female psychologist, **Noor / نور**, now appears in the
companion chat, the consultation page and all eight clinic rooms. The old
procedural chat hologram and the old Mixamo room therapist are replaced; the
pages use one shared GLB and one shared `ConsultantAvatar` implementation.
The room changes the specialty, starters and accent; it never changes the
person. Gemma 4 and the `/chat` contract are unchanged.

## Exact GLB

- File: `public/models/ravanplus-clinician.glb`
- Download: https://grab3d.com/dl/woman-rigged/woman-rigged.glb
- Page: https://grab3d.com/models/characters/woman/
- Manifest: https://grab3d.com/dl/woman-rigged/manifest.json
- License: CC0 1.0 Universal — https://grab3d.com/dl/woman/LICENSE.txt
- Source: Grab3D **Casual Woman** / `woman-rigged.glb`; AI-assisted
  (Meshy base and textures, then cleaned, textured and rigged in Blender).
- Size: **13,013,836 bytes** (12.41 MiB).
- Geometry: **242,433 triangles**, 171,151 vertices, one mesh (`char1`), one
  material (`Material_1`), three JPEG images (360,883 / 521,170 / 222,261
  bytes), 2048 textures, dimensions 0.905 × 0.368 × 1.700 m.
- Rig: **54 joints** (24 body + 30 finger bones), full-body, two clips
  `walk` and `run` (162 channels each).
- No facial morph targets in the file. The app builds three relative targets
  (`mouthOpen`, `smile`, `blink`) from the head's own vertices in
  `src/three/avatar/psychologist.ts`; the existing Persian viseme hook drives
  `mouthOpen`. The first implementation used the skinned local space and
  stretched the mouth into a vertical spike; the fixed version converts each
  world displacement through the inverse of the Head bone's own skin matrix
  before storing it in the morph target.
- Before: old Mint-built `public/models/ravanplus-psychologist.glb`
  (1,852,892 bytes, 19,840 triangles) and old Mixamo
  `public/models/psychologist.glb`; both remain in the repository as earlier
  assets, no current page loads them.

## Integration

- `src/three/doctor/DoctorHologram.tsx` is now a small wrapper around
  `ConsultantAvatar` (`variant="chat"`); it keeps the `doctor-hologram`,
  `doctor-hologram-state` and `doctor-hologram-fallback` test ids.
- `src/three/consult/ConsultantAvatar.tsx` is the shared assistant; it uses
  the same GLB, clinic room, Persian viseme and still fallback on the chat,
  consultation and rooms.
- `src/three/rooms/characters.tsx` uses the new GLB for `therapist`;
  `src/three/rooms/interiors.tsx` uses `<Avatar human="therapist">` in
  recovery, family, individual, calm, group, assessment and trauma rooms,
  and `childRoom.tsx` already did. All eight rooms now show Noor.
- `src/data/consultants.ts`: all eight rooms use the same `Noor / نور`
  identity; each specialty now matches its room's own name, including the
  three historical ids (`clinical-psychology` = assessment, `sex-therapy` =
  meditation/calming, `anxiety-stress` = group therapy).
- The general chat also shows Noor; the consultation page's disclosure
  labels her as an AI assistant, not a licensed psychologist.
- The 44 clinical profiles and therapist portraits (`src/data/therapists.ts`,
  `src/data/portraits.ts`, `public/portraits/`) are untouched.

## Animation and response checks

- Walk/run clips are in the GLB; the room scenes pose the seated therapist
  with the rig's bones. The chat/consultant page drives head listening and
  speaking motion, arm gestures, blinking and the `mouthOpen` viseme target.
- The chat page delays the 13 MB GLB load by 1.2 s after first paint so an
  in-flight answer and the composer are not blocked; `data-avatar-ready`
  reports when the rig is ready.
- A live inspector sent one Persian message on the Worker: exactly one
  `POST /chat`, one user bubble and one assistant answer; no duplicate
  answer, no second request, no unhandled rejection. The E2E suite covers
  the same path with two submits in one tick, retry, room isolation and
  source labels.
- The consultation page has a separate send path and its own transcript;
  its Worker tests and E2E stub tests pass.

## Checks and deployment

- Final code commit: `915962b` on `main` (pushed to `personal` /
  `Hrshahravi`); this report is the following docs-only commit.
- `build` job (TypeScript + full unit suite + Vite build): **passed**.
- `deploy` job (GitHub Pages): **passed**; live site:
  https://hrshahravi.github.io/Hamid-ravanplus/
- `e2e` job on `6649cc7` (the same avatar/chat code before the final
  specialty strings): **passed** — 92 passed, 2 skipped, 0 failed.
- `shots` job on `6649cc7` (8 rooms + chat visual review): **passed**.
- The final `915962b` e2e/shots runs were started with the final specialty
  and picture changes; the final live-site room check confirmed all eight
  rooms show `هوش مصنوعی · نور` and the room's own specialty.
- FreeMilk preview: `publish_preview` **succeeded**:
  https://hamid-ravanplus-fqbz--preview.freemilk.app
- Public FreeMilk Publish (Project Details) still needs the account sign-in in
  Settings; that is the only remaining step and it is the user's own account
  action.

## Pictures

- Before (old Mint-built assistant): `docs/avatar-preview-front.png`,
  `docs/avatar-preview-portrait.png`.
- After, chat page desktop: `visual-review-ci/chat-hologram-desktop-1440.png`.
- After, chat page phone: `visual-review-ci/chat-hologram-mobile-390.png`,
  `visual-review-ci/chat-mobile-390.png`.
- After, clinic rooms: `visual-review-ci/room-*.png` (all eight) and
  `visual-review-ci/close-child-adolescent.png`.
- All after pictures are from the visual-review workflow's real browser
  render, not hand-made; the chat picture was regenerated after the skinning
  fix.

## Honest limits

- The GLB is realistic-styled and AI-assisted, not a scan/MetaHuman.
- The runtime mouth, smile and blink targets are generated from a head-vertex
  box, not artist-authored blendshapes; they were rendered in the browser
  preview but a physical phone microphone/voice session was not run.
- The file is 13 MB and 242k triangles with no Draco/Meshopt compression;
  low-end phone frame rate was not measured.
- The live site was verified structurally (DOM, room identity, speciality,
  canvas mounted, one message/one answer); the test browser was in static
  mode, so its WebGL frames are evidenced by the workflow pictures, not by a
  live painted screen on this device.
