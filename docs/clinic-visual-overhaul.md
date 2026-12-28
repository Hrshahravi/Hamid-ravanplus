# RavanPlus 3D clinic visual overhaul

## 1. Full diagnosis of the original graphics problems

The audit inspected `src/three/consult/ClinicStage.tsx`, `src/three/rooms/**` (`RoomsScene.tsx`, `interiors.tsx`, `furniture.tsx`, `childRoom.tsx`, `finishes.ts`, `geometry.ts`, `characters.tsx`, `people.tsx`, `roomsData.ts`), `src/three/quality.ts`, `QualitySync.tsx`, `ConsultantAvatar.tsx`, the Canvas render settings and the CI visual-review/performance harness. No Noor asset, face, rig or animation logic was changed.

The rooms were inferior to Noor's ClinicStage for concrete, fixable reasons:

1. **Flat shell surfaces around the finished faces.** The room and corridor shell walls, outer-wall window returns and floor underlay were plain `Box`/`Slab` meshes with solid `MeshStandardMaterial` colours (`WALL_HEX`, `PLASTER_HEX`, `FLOOR_HEX`). The premium `finishes` were applied only to isolated planes, so raw flat paint showed above and below windows and at joins. The room floors' dark underlay also edged some finish floors. ClinicStage used finished materials everywhere.
2. **Curtains were solid beige boxes.** The outer window's "curtains" were 0.9 m wide, 1.9 m tall boxes in a flat `#b9ab92` material; in the screenshots they read as raw architectural columns flanking the window. There was no curtain rail, fold geometry or sheer material.
3. **Window outlook and glazing were flat.** The sky was a 256×512 two-band gradient with soft blobs; the glazing was an unlit transparent basic plane with no reflection. There was no stone sill or layered reveal.
4. **Room spot lights aimed at the world origin.** Every room built a `spotLight` without a target object; Three.js defaults its target to `(0, 0, 0)`, so the active room's key light pointed diagonally towards the corridor/world origin instead of at the room. The rooms were mostly lit by a weak global directional light (1.02), low ambient (0.26) and hemisphere (0.18), plus one weak point light, which produced flat, even showroom lighting. Only the child room had a properly targeted window sun.
5. **Mobile shadows and reflections were switched off.** `QUALITY_SETTINGS.balanced` had `shadows: false`; `StageEnvironment` in ClinicStage was enabled only on `high`, so the default mobile profile lost both grounding shadows and environment reflections. PBR materials therefore looked flat on phones.
6. **No architectural trim or ambient occlusion.** There was only a skirting board on the near/far partitions; no crown/cornice, no coved light line, no outer-wall baseboard, no corner articulation, and no wall-floor/ceiling occlusion. Ceilings were one flat plane with a slot or ring.
7. **Blank wall expanses and sparse focal points.** Several rooms left a large uninterrupted beige wall around the window or feature wall, with the only focal furniture pulled to the far side. The console/artwork, niches and slats existed in places but were not composed into a finished wall.
8. **Camera and lens too wide/far.** The room camera stood 4.35 m into the room with a 54/50/46° lens, showing large empty floor and ceiling areas and making furniture and Noor small; ClinicStage frames the subject tightly with a warm, layered backdrop.
9. **All eight rooms rendered in full everywhere.** Every room's entire interior, decor and point light was mounted even when not visible/occupied, producing about 1,955 draw calls in the corridor view on the software WebGL measurement (and eight active point lights). The child room alone had about 634 draw calls when active. This is heavy for mobile.
10. **No indoor shadow pass on balanced.** With `shadows: false` on the default mobile profile, the scene's shadow flags and contact planes could not ground furniture or Noor; there was no per-room shadow budget.

## 2. Files changed

- `src/three/rooms/RoomsScene.tsx`
- `src/three/rooms/interiors.tsx`
- `src/three/rooms/furniture.tsx`
- `src/three/rooms/finishes.ts`
- `src/three/rooms/geometry.ts`
- `src/three/rooms/childRoom.tsx`
- `src/three/quality.ts`, `src/three/quality.test.ts`
- `src/three/consult/ClinicStage.tsx`, `src/three/consult/ConsultantAvatar.tsx`
- `scripts/measureClinicPerformance.mjs`, `.github/workflows/clinic-performance.yml`
- This report

No dependency was added. No Noor asset, face, rig, prompt, room identity, interaction, Persian-first UI or API key was changed.

## 3. Improvements made across all eight rooms

Shared upgrades applied to every room:

- **Architectural shell and finish continuity:** wall shells now use the shared plaster finish materials; `OuterFlanks` covers the full wall height and adds the wall above and below the window, a honed marble/travertine sill with an oak reveal. Storey-height corner pilasters, outer-wall baseboards, a continuous walnut/oak skirting line and a layered crown moulding with a lit cove line frame every room.
- **Ambient occlusion:** painted wall-base and ceiling-edge gradient planes (plus pilasters) ground walls on every profile without a post-processing pass.
- **Ceilings:** plaster ceilings gain a recessed tray outline; timber ceilings keep their battens and lit channel; every room keeps its own ceiling language.
- **Windows:** clear reflective glazing (`windowGlass`), a timber frame with mullions and transoms, a bronze inner reveal, a bronze curtain rail with finials and two pleated sheer drapes (real folded curtain geometry, woven translucent linen texture). The sky outlook is now a 384×768 layered overcast-morning sky with sun bloom, soft clouds, distant hills, tree crowns and haze.
- **Lighting:** the shared room spot light now has a real target on the room floor and casts a profile-sized soft shadow for the active room (512 on balanced, 1024 on high). The global lighting is now a warm key directional from the window side, a cool fill from the opposite side, lower ambient and hemisphere fill, plus the room's own warm point and practical lights. Tone mapping stays ACES with a measured exposure. Balanced gets one active-room shadow; high adds the global shadow; low keeps the light pools/contact shadows.
- **Materials and textures:** upgraded hand-knotted rug texture (layered border, field lattice, medallion), richer plaster/sky/curtain maps, and existing oak, travertine, marble, walnut, bronze, felt, fabric, leather and ceramic finishes reused throughout.
- **Composition:** room camera moved closer to the doorway corner (≈3.5–3.95 m into the room) with a 51/47/43° aspect-aware lens (60° for the four-zone child room), producing a more architectural diagonal frame with less empty floor/ceiling and a larger Noor.
- **Performance:** unvisited rooms now render only their shell, door, window and signage; the interior and room point light mount only for the active room or the rooms beside the current corridor stop. This cut measured corridor draw calls from about 1,955 (148k triangles) to about 938 (71k triangles) and removed seven interiors and their lights from the corridor pass. Quality profiles add `shadowMapSize` (2048 high / 1024 balanced / 512 low), keep balanced shadows on, and tune the studio environment per profile (0.58 / 0.44 / 0.30). `QualityWatcher` + `RenderScaleSync` continue to adapt pixel ratio from measured FPS.
- **Noor:** the same shared premium Rocketbox Noor remains the therapist in every room and on chat/consultation; only the surrounding clinic environment and shared reflections changed. The avatar assets, rig, facial targets and interaction logic are untouched.

Per-room identity preserved and dressed:

| Room | Preserved identity | Added/reworked in this pass |
| --- | --- | --- |
| Child & adolescent | Four working zones, play rug, dollhouse, easel, child/adolescent/therapist rigs | Shared crown/cove/pilasters/AO, pleated drapes and marble sill, richer sky, active shadow from the window sun and corrected room spots; timber ceiling and gallery kept |
| Psychological assessment | Desk, monitor, observation glass, assessment library | Monitor moved off the therapist's face; shared architecture and window dressing; desk spot now aimed at the desk with profile shadow; marble sill and plaster wall finish around the window |
| Individual psychotherapy | Desk, two visitor chairs, walnut feature wall and library | New console with decor under the framed work on the feature wall; new crown, pilasters, AO, drapes, reflective glazing, sky and warm/cool room lighting |
| Couples, divorce & family | Family sofa, armchairs, central table, acoustic panels, play space | New framed artwork and object grouping on the console's outer-wall flank; shared architecture, drapes, sill, sky and room-targeted lighting |
| Meditation & calming | Stone focus wall, floor cushions, low stone table, paper pendant | New artwork on the outer flank above the floor lamp; shared trim/cove/AO, drapes and window sill; softer warm key with the corrected pendant/room spot |
| Group therapy | Nine-chair circle, no table, acoustic felt and lit ring | New artwork above the console on the outer flank; shared architecture, drapes, sill, sky and a correctly aimed shadow-casting room spot |
| Trauma & grief | Two chairs, low table, soft rug, niche, bookshelf wall | New artwork above the console on the outer flank; shared architecture, drapes, sill, sky and warm room spot with soft shadow |
| Addiction & compulsive behaviour | Two green armchairs, round table, living green wall, timber ceiling, slatted feature | Shared architecture, drapes, sill, reflective glazing and sky; corrected room spot with profile shadow; cooler fill against the warm timber ceiling |

## 4. Before-and-after screenshots

Baseline pictures were taken from the live visual-review branch before this change and are kept in this chat's scratchpad under `/scratchpad/baseline-*.png`:

- Mobile: `baseline-corridor.png`, `baseline-room-child.png`, `baseline-room-assessment.png`, `baseline-room-individual.png`, `baseline-room-family.png`, `baseline-room-calming.png`, `baseline-room-anxiety.png`, `baseline-room-trauma.png`, `baseline-room-addiction.png`.
- Desktop: `baseline-desktop-individual.png`, `baseline-desktop-child.png`, `baseline-desktop-assessment.png`, `baseline-desktop-family.png`, `baseline-desktop-calm.png`, `baseline-desktop-group.png`, `baseline-desktop-trauma.png`, `baseline-desktop-addiction.png`.

After pictures are rendered by the `Visual review` workflow (the same suite that produced the baseline) and published to the `visual-review` branch; their file names are `00-corridor-lobby.png`, `01-corridor-stop-1.png` … `04-corridor-stop-4.png`, `room-<id>.png`, `close-child-adolescent.png`, and `desktop-<id>.png`. They were downloaded to `/scratchpad/vr-...` for side-by-side comparison in the chat report.

Visual inspection of the `b7ebd4f` render (all eight rooms at mobile and desktop, the four corridor stops and the large child-room view; one canvas mounted, no fallback) confirmed the architectural and material upgrade across every room — full-height finished walls, layered ceilings and crown/cove, pleated sheer drapes and mullioned reflective glazing with the new sky, targeted warm spots, consistent composition, and the unchanged shared Noor. It also found two composition regressions, both fixed in `c76ff15`:

- **Psychological assessment:** the monitor had been moved to the local −x side, which lined up with Noor from the room camera and hid her. It is back on the +x side (still a smaller 0.8 × 0.48 screen), leaving Noor visible beside it.
- **Addiction & compulsive behaviour:** the floor lamp at `into(2.3), zc + 2.9` sat beside the new camera on desktop and was cropped as a large white shape at the right edge. It is moved into the room (`into(4.2), zc − 2.6`), where it lights the seating area and stays in frame on mobile and desktop.

The `Visual review` workflow re-rendered the same views on the fix commit `c76ff15` (published on the `visual-review` branch as `9554ec4`, `canvases: 1`). The updated assessment (`room-clinical-psychology.png`, `desktop-clinical-psychology.png`) and addiction (`room-addiction.png`, `desktop-addiction.png`) pictures were inspected and confirm both fixes: Noor is fully visible beside the smaller monitor in assessment on phone and desktop, and the addiction floor lamp stands complete in the back-left corner by the slatted wall with no cropped white shade at the right edge. The remaining rooms and corridor stops were unchanged by `c76ff15` and were already inspected from the `b7ebd4f` render; no blank canvases, fallbacks or page errors were reported. The live GitHub Pages deployment of `c76ff15` was also checked in a browser session (assessment and addiction, desktop and phone aspect) with the same result.

## 5. Performance measurements

Measured by `scripts/measureClinicPerformance.mjs` in headless Chromium with **software WebGL (SwiftShader)** on GitHub Actions, 390×844 at DPR 2 (mobile) and 1280×800 at DPR 1 (desktop). This is CI evidence, not a physical-device result; the adaptive watcher settles on the `low` profile after slow software frames, so the reported FPS is the low-profile floor, not the balanced/high on-device target. Full JSON is attached to the workflow run (`clinic-performance-report` artifact). The table is from the `b7ebd4f` run; the measure workflow also passed on `c76ff15` (5m 11s), whose only code change from `b7ebd4f` is the placement of one monitor, one floor lamp and removal of one decorative plane, so the budgets are unchanged.

| View | Mobile FPS (software) | Mobile calls / triangles | Desktop FPS (software) | Desktop calls / triangles |
| --- | --- | --- | --- | --- |
| Corridor (lobby) | 3.0 fps | 938 / 71,420 | 1.4 fps | 1,607 / 188,047 |
| Child & adolescent | 3.2 fps | 466 / 73,179 | 1.1 fps | 970 / 116,487 |
| Psychological assessment | 3.5 fps | 209 / 30,666 | 1.4 fps | 286 / 36,790 |
| Individual psychotherapy | 3.2 fps | 234 / 34,916 | 2.0 fps | 305 / 41,640 |
| Couples & family | 2.7 fps | 212 / 33,884 | 1.3 fps | 314 / 49,408 |
| Meditation & calming | 3.8 fps | 207 / 28,044 | 1.6 fps | 315 / 39,386 |
| Group therapy | 2.3 fps | 361 / 60,250 | 1.1 fps | 510 / 91,386 |
| Trauma & grief | 3.1 fps | 207 / 31,978 | 1.6 fps | 301 / 40,594 |
| Addiction | 2.2 fps | 224 / 31,652 | 2.6 fps | 325 / 44,444 |

Initial load (headless software, mobile viewport): 7,885 ms including the first WebGL frame; earlier room-scene iterations loaded in about 0.7 s before the heavy first-frame compile on the same software runner. No physical iPhone/Android measurement is available in this environment; that remains an unverified gate for the final mobile target.

## 6. Tests and verification

| Check | Result |
| --- | --- |
| `npm run lint` (tsc) | PASS at `c76ff15` (Deploy/build job) |
| `npm test` (unit tests incl. new quality-profile shadow test) | PASS at `c76ff15` (Deploy/build job) |
| `npm run build` | PASS at `c76ff15` (34s) |
| Playwright E2E (screenshot specs excluded by design) | PASS at `c76ff15` (8m 24s) |
| Clinic performance workflow | PASS at `c76ff15` (5m 11s); reports from `b7ebd4f` above |
| Noor asset gate | PASS at `a55cfca` / `47a619d` (baseline unchanged; no avatar asset touched) |
| Visual review (before/after screenshots) | PASS at `c76ff15` (15m 5s), pictures published on `visual-review` |
| Visual review screenshots inspected | Done: `b7ebd4f` all rooms + corridor stops; two regressions fixed in `c76ff15`; updated assessment/addiction inspected from `9554ec4` |
| Deploy to GitHub Pages | PASS at `c76ff15` (9s) |
| Live page browser verification | Done on deployed `c76ff15` (assessment and addiction, desktop and phone aspect) |
| Physical-device FPS | Not available in this environment |

## 7. Commit hashes and deployment

- `a52c496` — premium lighting, architecture and finishes for the rooms
- `2069592` — enable the stage environment on every 3D profile
- `476da7d` — merge remote Noor performance report
- `0b0a7cb` — cull unvisited rooms and keep one mobile room shadow
- `b7ebd4f` — merge remote Noor performance report and build deployed for verification
- `c76ff15` — fix assessment monitor occlusion and the cropped addiction floor lamp; passes lint, unit tests, build, E2E, clinic measure, visual review and deploy
- The report file was committed separately as documentation only.

Live site: https://hrshahravi.github.io/Hamid-ravanplus/
Preview: https://hamid-ravanplus-fqbz--preview.freemilk.app
Worker: https://ravanplus-chat.hrshahravi.workers.dev
