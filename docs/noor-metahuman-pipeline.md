# Noor MetaHuman replacement — feasibility and production pipeline

**Status: feasibility and pipeline preparation only.** No MetaHuman has been created, converted or loaded into the app yet. The current Rocketbox Noor remains the working production avatar and fallback; nothing in `src/three/avatar/` or `src/three/consult/` is changed by this document. MetaHuman will be reported as integrated only after a real model has been created, converted to GLB, loaded in the app, and measured on a mobile browser.

## 1. Target

A realistic adult female psychologist for RavanPlus:

- professional, calm, modern appearance; natural skin tone and realistic surface detail;
- detailed eyes (separate eyeballs/cornea), teeth, gums and tongue inside a mouth that closes and opens naturally;
- layered hair with soft alpha or cards that reads well at portrait distance and from behind;
- full facial animation: all 52 ARKit shapes plus the 15 RavanPlus Persian visemes, driven by the existing text/voice flow;
- integrated into the existing clinic rooms, consultation page and companion chat through the same `AvatarController` / `ConsultantAvatar` contract — not a separate demo scene;
- high visual quality on mobile browsers (WebGL), no VR, no desktop-only runtime dependency.

## 2. Feasibility findings

| Area | Finding | Consequence |
| --- | --- | --- |
| Licence | MetaHuman characters are included in the standard Unreal Engine licence, free under $1M lifetime gross revenue; MetaHuman's own info page says characters may be used with any engine or creative software; Devkit/OpenRigLogic are MIT. | Usable in a Three.js app without a UE runtime. The project stays under the free revenue tier; a licence review is still needed before commercial launch above that tier. |
| Creation tooling | MetaHuman creation and cloud autorigging/texture synthesis run in Unreal Engine 5.6+ with the MetaHuman Creator plugin and an internet connection (or through the MetaHuman web tools where available). | Requires a desktop workstation with UE 5.6+ and a GPU; it cannot run on the FreeMilk iPhone/CI runner. This is the main pipeline blocker. |
| Facial rig | MetaHuman ships a full face control rig and ARKit-compatible expression controls, far beyond Rocketbox. | Best facial animation foundation, but the export must be converted to a Three.js-friendly skeleton/morph set; the control rig itself does not run in the browser. |
| ARKit blendshapes | ARKit shapes exist in MetaHuman, but they must be exported/mapped or baked to glTF morph targets with the same names the app drives (`AK_01` … `AK_52`). | The conversion step must verify 52/52 coverage; the asset gate reports it. |
| Persian visemes | MetaHuman has no built-in RavanPlus `AA_VI_00…14` set. | Author 15 visemes on the MetaHuman head (silence, PP, FF, TH, DD, KK, CH, SS, nn, RR, aa, E, I, O, U) and export them as morph targets. This is explicit production scope, not an assumption. |
| GLB conversion | Export from UE → FBX/USD or glTF; clean in Blender; decimate to the mobile budget, keep separate eye/teeth/hair meshes, bake textures to 2K, compress to KTX2 (Basis Universal) with Meshopt. | No Unreal runtime in the browser. The conversion pipeline is the highest-risk engineering step. |
| Texture quality | MetaHuman source textures are high resolution; mobile needs roughly 2K for the head skin and 1K–2K for hair/clothing, with albedo, normal, roughness, specular/SSS approximation. | Source 4K/8K maps must not ship raw to mobile; the asset gate rejects maps below 512 and requires the primary head map to be at least 2048. |
| Browser compatibility | Static glTF/GLB, KTX2 + Meshopt, standard Three.js loading path already used by `psychologistAsset.ts`; custom shader work needed for skin/eye/hair realism. | Fits the existing static GitHub Pages + Three.js app; no server or engine runtime. |
| Mobile performance | MetaHuman source is far over mobile budgets. Target: ≤60k–80k triangles for the whole character, ≤90k vertices, 1 character, 1 skinned mesh group, ≤30–50 draw calls, 2K KTX2 head maps, low-quality LOD fallback. | Must be measured on a physical mid-range phone, not only headless SwiftShader. Current production report baseline: 31–41 FPS in headless software rendering; a phone run is still a required gate. |
| Persian speech and lip-sync | Existing runtime drives 5 vowel visemes (`aa, E, I, O, U`) through `src/voice/avatarVisemes.ts` and maps letters by mouth shape. The Rocketbox fallback cannot show the 10 consonant shapes because they were dropped at build time. | MetaHuman integration adds the full 15-shape path, while the existing 5-vowel path stays for Rocketbox fallback. Runtime must detect which morph names exist instead of assuming the full set. |

## 3. Production pipeline

### Stage A — Create the MetaHuman (workstation)
1. UE 5.6+ with MetaHuman Creator plugin, internet connected.
2. Create an adult female character matching the RavanPlus brand: natural skin, dark hair suitable for a Persian-speaking psychologist, neutral professional clothing, closed-mouth neutral base expression.
3. Export the character at high quality to FBX (or glTF where the exporter supports it): head, eyes/cornea, teeth, gums, tongue, lashes, brows and hair as separate objects; include the face rig/skeleton and blendshapes.
4. Record the licence and asset provenance in this file (who created it, date, UE version).

### Stage B — Bake and convert (workstation/Blender)
1. Import into Blender, remove UE-only helpers, keep separate render meshes.
2. Build one mobile LOD: decimate to the triangle budget while preserving loops around eyes, mouth and jaw; verify no holes at the lips/eyelids.
3. Bake/transfer textures to 2K: albedo, normal, roughness, specular/SSS approximation; hair maps with alpha.
4. Bake/rename facial shapes:
   - 52 ARKit morph targets named `AK_01_BrowDownLeft` … `AK_52_TongueOut` (same list as the Rocketbox audit);
   - 15 Persian visemes named `AA_VI_00_Sil`, `AA_VI_01_PP`, `AA_VI_02_FF`, `AA_VI_03_TH`, `AA_VI_04_DD`, `AA_VI_05_KK`, `AA_VI_06_CH`, `AA_VI_07_SS`, `AA_VI_08_nn`, `AA_VI_09_RR`, `AA_VI_10_aa`, `AA_VI_11_E`, `AA_VI_12_I`, `AA_VI_13_O`, `AA_VI_14_U`.
5. Export GLB with Meshopt geometry compression and KTX2 (BasisLZ) textures. Keep separate parts as separate named meshes/materials (`eye`/`cornea`, `teeth`/`gums`/`tongue`, `hair`, `lash`, `brow`): the asset gate reads mesh and material names, never bone names, so an eye bone does not count as an eyeball mesh.
6. Name the candidate `public/models/noor-metahuman.glb` (LOD) and optionally `noor-metahuman-hd.glb`; do not load it from production code until it passes the gate and visual review.

### Stage C — Gate and integrate
1. `node scripts/noor/assetGate.mjs --enforce public/models/noor-metahuman*.glb` must pass: triangle budget, joints, textures, separate eyes/mouth/hair, 52/52 ARKit, 15/15 Persian visemes.
2. Upload a desktop and phone-sized studio render of the candidate and review against the Rocketbox baseline.
3. Add the candidate to the existing avatar loader behind a fallback: if the MetaHuman GLB is absent or fails to load, the Rocketbox avatar still renders exactly as today.
4. Extend the viseme driver so a model exposing `AA_VI_00…14` uses the full set; a model exposing only the five vowel shapes keeps the current path. Keep the existing `src/voice/avatarVisemes.ts` letter mapping and `persianVoice.ts` boundary timing; add the consonant mapping only in the MetaHuman path.
   - Prepared ahead of the candidate: `src/voice/metaVisemes.ts` defines the 15 canonical shape names, the Persian letter map, the 5-vowel fallback and `visemeCapabilities()` / `resolveVisemeShape()` over a mesh morph dictionary, with unit tests in `src/voice/metaVisemes.test.ts`. It is deliberately **not wired** into `ConsultantAvatar.tsx` yet, so the Rocketbox path and live site are unchanged; wiring happens only when a real candidate contains the shapes.
5. Test real Persian speech (text-to-speech on a real device and microphone input): watch jaw/lip shapes for at least the eight room sample prompts, lips closure on ب/پ/م, labiodental ف/و, and sibilants ش/س; record pass/fail and any shape that has no visible motion.
6. Measure FPS, memory and load time on a physical mid-range phone in chat, consultation and room contexts; keep the Rocketbox fallback if the candidate misses budget on the worst device.
7. Update the production asset only after all gates pass, then deploy to GitHub Pages and the Worker-backed live site.

## 4. Acceptance gates

| Gate | Target |
| --- | --- |
| Geometry | 15,000–80,000 triangles, ≤90,000 vertices; eyes/mouth clean in close-up |
| Skeleton | Skinned character with ≥20 joints; face animation works without UE runtime |
| Textures | KTX2; primary head map ≥2048 px; no texture below 512 px |
| Separate parts | Eyes/cornea, teeth/gums/tongue, hair exist as separate meshes/materials |
| ARKit | 52/52 shapes present and driven where the app expects them |
| Persian visemes | 15/15 shapes present; 5-vowel fallback remains for Rocketbox |
| Browser compatibility | Loads with the existing Three.js GLTFLoader + KTX2 + Meshopt path; no UE runtime or desktop-only dependency |
| Mobile performance | Measured on a physical phone; target ≥30 FPS in chat/consultation; memory within mobile browser budget |
| Integration | Appears in chat, consultation and the eight clinic rooms through the existing avatar contract; fallback to Rocketbox works |
| Voice/lip-sync | Real Persian speech produces matching jaw/lip movement; no stuck-open or frozen mouth |
| Functional preservation | Existing text/voice chat, eight rooms, history, safety fallbacks and `/chat` contract unchanged |

## 5. What is blocked here, and what can proceed without it

**Blocked on a desktop workstation with Unreal Engine 5.6+ (and GPU):** creating the MetaHuman, running MetaHuman's cloud autorig/texture synthesis, exporting the FBX and authoring the 15 Persian visemes on the new head. This cannot be done on an iPhone; the CI runner is Linux headless and has no UE installation.

**Can proceed now (and is prepared):**
- the asset gate (`scripts/noor/assetGate.mjs`) and the *Noor asset gate* workflow, which measure any candidate GLB against every numeric gate;
- this feasibility and production plan, including licence, rig, viseme and mobile budgets;
- keeping Rocketbox as the verified fallback while no candidate exists.

**Next action for the owner:** on a workstation with UE 5.6+, create the MetaHuman, export it, and place the converted candidate in `public/models/noor-metahuman.glb` (or open a branch with it). The gate workflow then reports exactly what remains before visual review and integration. Do not describe MetaHuman as integrated until that candidate loads and passes.

## 6. Blockers record

- Historical note: before the Petros AI migration, the live Worker reported `ai:false, gateway:false` because the old gateway key was missing; with the keyless Petros gateway (`docs/petros-ai-integration.md`) that blocker is cleared. Live Persian model validation remains recorded in `docs/petros-ai-integration.md`. This did not block the Noor asset work.
- MetaHuman creation requires Unreal Engine 5.6+ on a desktop with a GPU; no such machine is available in this chat environment.
- No physical phone test has been run yet for either avatar.

## 7. References

- `docs/noor-photorealism-investigation.md` — measured Rocketbox baseline and the Strategy A/B/C evaluation.
- `docs/noor-lipsync-test-plan.md` — automated checks and the real-device Persian speech/lip-sync test protocol and recording template.
- `docs/premium-avatar-build-report.json` / `docs/premium-avatar-audit.json` — exact ARKit and viseme names of the current asset.
- `scripts/noor/assetGate.mjs` — dependency-free GLB gate used by `.github/workflows/noor-asset-gate.yml`.
- `https://www.metahuman.com/license`, `https://www.metahuman.com/ai-info`, `https://www.metahuman.com/faq`, `https://www.unrealengine.com/eula/unreal`.
