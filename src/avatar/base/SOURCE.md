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

The old Mixamo woman in `public/models/psychologist.glb` is still used by the
rooms scene, so it is kept. The consultation page no longer loads it.
