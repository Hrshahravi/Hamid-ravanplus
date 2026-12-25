# Noor photorealism — root-cause investigation and asset recommendation

**Scope:** RavanPlus Noor (Microsoft Rocketbox `Business_Female_01`, MIT) in the Three.js/R3F mobile app. No Noor production source was changed for this investigation, no purchase or paid service was used, and the eight clinic rooms, chat, consultation, Persian UI, `/chat` contract and fallbacks are unchanged.

## 1. Conclusion

**Rocketbox must be replaced for a genuinely photorealistic female digital human.** The current asset is a 2014-era game-resolution single mesh, not an AAA/MetaHuman-class character. Shader, lighting or camera tweaks cannot fix its geometry, topology, hair, eyes, mouth interior or missing facial controls. The most recent visual pass reached the ceiling of this asset; further cosmetic tuning would not move it into the photoreal category.

**Recommended primary path: Strategy A (MetaHuman-based character), with the current Rocketbox kept live until a converted MetaHuman passes mobile budgets and the Persian lip-sync tests.** No free asset found today satisfies *photorealistic + Persian lip-sync + browser/mobile* simultaneously. Strategy B has no free AAA option with a documented ARKit/viseme face; Strategy C has the highest photoreal ceiling next to MetaHuman but costs months of scan, rig and shape-authoring work.

## 2. What the source asset actually is

Inspected from the source Rocketbox FBX and both built GLBs (`public/models/ravanplus-noor-lite.glb`, `public/models/ravanplus-noor-hd.glb`):

| Item | Measured |
| --- | --- |
| Total unique vertices | **4,822** |
| Total polygons | **8,966** |
| Primitives | body/head/clothing pieces; per primitive ≈ 3,659 + 1,836 + 624 verts |
| Triangles | 5,146 + 3,206 + 614 |
| Separate eye/cornea meshes | **None** — eyes are part of the head mesh, painted |
| Teeth / gums / tongue | **None** — mouth interior is a flat painted/shaded surface |
| Eyelashes / eyebrows | Painted / low-detail texture, not separate geometry |
| Hair | One **614-triangle** solid shell/helmet-like mesh with a stretched texture; stray striped accessory geometry behind the head |
| Skin | One shared head material; **no SSS**, no roughness map, no metallic map |
| Morph targets in GLB | **57**, of which the app kept **31** (26 ARKit + 5 Persian vowels) |
| Source visemes | `AA_VI_00..14` (15) — 10 consonant shapes were dropped at build time |

Compared with a genuine MetaHuman (typically 80k–200k+ triangles, separate eyeballs and cornea with refraction, layered hair cards/grooms, separate teeth/gums/tongue, 100+ ARKit-like facial controls, wrinkle/normal/roughness/subsurface maps), this is **not close** in any category except "has a face texture and a rig".

## 3. Root cause by category

### 3.1 Geometry and topology (the dominant cause)
- At close-up, the jaw, neck and cheek silhouette shows polygonal facets; the nose/ear contours are low-poly.
- The head, eyes, lashes and brows share one mesh and one material. There is no eyeball rotation or specular highlight on a curved cornea, so the eyes read as flat and painted at close range.
- Opening the jaw (`AK_25_JawOpen = 1`) exposes a flat grey/pink mouth interior and a white seam; there are no teeth, gums or tongue to show.
- Hair is a 614-triangle solid shell with stretched UVs and jagged alpha edges; from behind, a stray striped object is visible on the back of the head.
- The small vertex count leaves no facial crease/wrinkle geometry; expression detail relies on a handful of morphs.

### 3.2 Skin material and rendering
- The raw HD GLB ships `MeshPhysicalMaterial` with a `specularIntensityMap` (2048 in HD, 1024 in Lite via KTX2 `KHR_materials_specular`). There are no maps for roughness, metallic, clearcoat, transmission, sheen, thickness or ior, and no subsurface scattering.
- The app's `tunePremiumMaterials()` in `src/three/avatar/psychologist.ts` converts materials to `MeshStandardMaterial` and drops `specularIntensityMap` and the KHR specular/clearcoat extension, then applies a uniform roughness (body 0.84, head 0.52, hair 0.88) and boosts normal scale (1.15 / 1.45).
- **This is a real technical loss** of the authored specular variation, but it is a *minor* visual cause compared with the geometry/hair/eye/teeth limits. Side-by-side studio renders of the raw HD GLB with `MeshPhysicalMaterial + specular map` and the app-converted `MeshStandardMaterial` show only a subtle sheen difference; the face is still the same low-detail asset.

### 3.3 HD asset loading and texture size (verified)
- Production report `docs/noor-performance-report.json` recorded `nodeLevel: hd` for chat mobile, chat desktop and consultation.
- Raw HD GLB loaded in the browser decodes all **7 textures at 2048×2048** (Lite: 1024×1024), KTX2 BasisLZ/ETC1S supercompression, 12 mip levels HD / 11 Lite. So HD is genuinely loaded in the app; the live visual limit is the source data, not a silent Lite fallback.
- However, the app's runtime canvas is capped by mobile quality scaling: about 332×230 at low/1× and ~468×322 at balanced/2×. At chat framing the face occupies a small slice of that, so face detail is under-sampled on screen. Raising canvas resolution would help crispness of the existing texture but cannot create missing geometry, eyes, teeth or hair.

### 3.4 Morph targets, ARKit and Persian visemes
- The pruning did **not** degrade currently implemented expressions: the 26 dropped ARKit shapes are not driven anywhere in the runtime. The kept count is actually **31**, not 29 as the code comment/docs say (26 ARKit + 5 visemes), and all 57 GLB shapes have non-zero deltas (the hair/opacity primitive has 57 targets but only blink shapes move it).
- Kept ARKit: 01,02,03,04,05,07,08,09,10,11,12,13,14,15,16,17,18,21,22,25,32,36,37,38,44,45 — **26 of 52** ARKit shapes. Missing are jaw-side, mouth-close/pucker detail, frown, stretch, cheek puff, tongue, eye squint, plus many brow/lid/nose micro-shapes.
- Kept Persian visemes: `AA_VI_10_aa`, `11_E`, `12_I`, `13_O`, `14_U` — **5 of the 15** in the source FBX. Consonants `AA_VI_00..09` were dropped at build time, so closed-lip consonants (m/b/p), f/v, s/sh, t/d, etc. cannot be shown as distinct shapes.
- Viseme mesh deltas are small: aa max 0.0274 (454 verts), E 0.0125 (427), I 0.0087 (385), O 0.0164 (471), U 0.0053 (132). Lip-sync is therefore a modest jaw/lip approximation even for the five vowels.
- **Driving 52 ARKit + 15 visemes would not make this asset photoreal**; it would only improve expressive coverage on a low-detail head.

## 4. Genuine MetaHuman comparison — no false equivalence

A MetaHuman has separate eyeballs with cornea/refraction and tear line, layered hair cards/grooms, separate teeth/gums/tongue, skin subsurface scattering and pore/wrinkle detail, and 100+ facial controls. Rocketbox has none of these; it has a painted face on ~3.6k head-region vertices and a helmet hair mesh. The gap is asset-class, not rendering-settings. Calling the current character "MetaHuman quality" or "AAA photoreal" would be misleading.

## 5. Strategy evaluation

| Criterion | A — MetaHuman-based browser character | B — Genuinely photorealistic licensed asset (no purchase) | C — Custom photogrammetry character |
| --- | --- | --- | --- |
| Actual visual quality | Genuine MetaHuman-class: photoreal skin, eyes, teeth, hair (after export/conversion). Highest. | Renderpeople free scans: realistic face/skin/clothing, 10–15k polys, 8k PBR textures; **no documented ARKit/viseme face rig** → lip-sync is a problem. HumanForge/MakeHuman CC0: separate eyes/lashes/teeth/tongue and ARKit shapes, ~26.7k tri, ~3 MB GLB, but previews look waxy/uncanny, not AAA. Ready Player Me is stylized and account-bound; Blender Rain is stylized. | Potentially photoreal for face/clothing; hair and eyes still need separate work; quality depends entirely on scan quality and cleanup. |
| Commercial licensing | Included in standard Unreal Engine licence; free under $1M revenue (UE terms above); MetaHuman docs state characters may be used with any engine/creative software. Devkit/OpenRigLogic MIT; Maya/Houdini/Marvelous plugins exist. | Renderpeople free models: free commercial use, no registration (their page). HumanForge assets CC0 (LICENSE.ASSETS.md). Ready Player Me has its own terms. No purchase needed for the free tiers. | Owned outright if the model releases/consents cover the scan; licence cost lowest; legal/model-release work needed. |
| Browser compatibility | Requires export/conversion from UE to glTF, aggressive LOD reduction, 2K KTX2 textures, custom Three.js skin/eye/hair shaders. Highest integration complexity. | Renderpeople OBJ/FBX + 8k maps → similar glTF/KTX2/LOD conversion; no face rig. HumanForge already GLB with ARKit shapes (best browser starting point, visually weaker). | Whatever you build (usually glTF); full control of budgets. |
| Mobile performance | Needs real engineering: MetaHuman source is far over mobile budgets; without LOD/2K KTX2 and shader simplification it will not run on phones. Target must be a reduced single character (~30–60k tris, 2K/1K KTX2) plus GPU-friendly skin/eye approximations. | Renderpeople scans need decimation and texture downscaling; 8k maps too heavy. HumanForge ~3 MB GLB is mobile-friendly. | Depends on scan resolution and retopo; can be budgeted from the start. |
| Persian lip-sync compatibility | MetaHuman has no built-in RavanPlus `AA_VI` visemes; must add the 15 Persian visemes + drive ARKit/control rig in Three.js. Best underlying facial rig, so worth it. | Renderpeople free models have no documented face shapes → would need ARKit/viseme authoring (weeks) or audio-only jaw fake. HumanForge has ARKit shapes but no `AA_VI`; add 15 shapes (easier, scriptable). | Must author ARKit + 15 visemes from scratch during rigging; fully controllable but time-consuming. |
| Integration cost/complexity | Highest: Unreal Engine 5.6+ with MetaHuman Creator plugin and internet cloud autorigging/texture synthesis, export to glTF, LODs, shader rewrite, viseme authoring, QA on device. | Medium: asset swap + shader/LOD work; but the free options either lack lip-sync shapes or look below photoreal, so a hybrid (Renderpeople face/hair + rigged shapes) is still a project. | Highest effort/time (months): shoot/scan with a real model, Meshroom/COLMAP/Blender retopo, rig, shape authoring; not a quick swap. |

**Purchases/paid services:** none used. Paid MetaHuman courses, paid Renderpeople catalogue entries, Ready Player Me paid tiers and custom scan studios are out of scope under the "no purchase" constraint.

**Recommendation:** Start Strategy A as the primary track (a modular MetaHuman export → glTF + mobile LOD + KTX2 pipeline, then add the 15 Persian visemes and ARKit mapping). Keep the current Rocketbox build live and recoverable until the new character beats it on device. In parallel, do not bet on Strategy B alone: the only free assets with a browser-ready face rig (HumanForge) are not AAA photoreal, and the best-looking free scans (Renderpeople) lack a documented face rig. Strategy C is the fallback if a real model, consent and scan time can be arranged, and can reuse the same glTF/shape pipeline.

## 6. Interim (non-cosmetic) improvements worth doing, in order

1. **Do not chase photorealism on Rocketbox with more shader/lighting/camera tuning.** The ceiling is geometry/data.
2. If any immediate improvement is wanted on the live asset: restore the authored `specularIntensityMap` (keep `MeshPhysicalMaterial` or transfer its specular term) and remove the uniform-roughness override; add the 10 dropped consonant visemes `AA_VI_00..09` from the source FBX; fix/remove the stray hair accessory and replace the stretched hair texture. These improve fidelity modestly but do not change the asset class.
3. Raise the mobile Renderer pixel ratio cap slightly where device budget allows so the existing 2048 face texture is actually sampled; measure on physical devices first.
4. For the replacement: define pass/fail gates before any asset is swapped — 2K KTX2, ≤60k triangles, ≥30 FPS target on mid-range phones, all 52 ARKit shapes + 15 Persian visemes driven, eyes/teeth/hair readable at portrait framing, and a side-by-side visual review against the current Rocketbox.

## 7. Evidence

Raw HD GLB studio renders, input/output material comparison, HumanForge/MetaHuman references and the full-resolution screenshots are attached in this chat's artifact: `/scratchpad/Noor_Photorealism_Investigation.md` (with image links, including the raw-face close-ups, the jaw-open mouth interior, hair from behind, and the Material A/B comparison). Existing app visual-review captures are in `visual-review-ci/noor-v2-*.png` (chat, consult, face, full body, all eight rooms, mobile and desktop).

## 8. Verified sources for this investigation

- MetaHuman licence: https://www.metahuman.com/license
- MetaHuman AI info (character use outside Unreal): https://www.metahuman.com/ai-info
- MetaHuman FAQ: https://www.metahuman.com/faq
- Unreal Engine EULA: https://www.unrealengine.com/eula/unreal
- Renderpeople free 3D people: https://renderpeople.com/free-3d-people/
- HumanForge: https://github.com/abdulrehman043/humanforge (LICENSE.ASSETS.md CC0)

## 9. Limitations

- No physical iPhone/iPad/Android device was available for this investigation; performance numbers come from the headless production report (`docs/noor-performance-report.json`, SwiftShader).
- The MetaHuman evaluation is based on official MetaHuman documentation/images and the known MetaHuman feature set; no MetaHuman asset was created or converted in this repository yet.
- No purchase, licence checkout or paid service was used.
