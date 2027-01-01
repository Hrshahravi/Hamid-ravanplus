# Noor: Persian-first platform and HumanForge avatar report

Date: 2026-01-01 (repository build clock). This report covers the latest mission only; earlier TTS/lip-sync reports remain valid background.

## 1. What changed

### Persian-first product defaults

- The app opens in Persian (`fa-IR`, `dir="rtl"`) with no IP, location, browser or OS language sniffing. `readStoredLang()` defaults to `fa`; only an explicit stored `en` switches to English. German is not offered or auto-selected.
- `index.html` now declares `<html lang="fa-IR" dir="rtl">`.
- Noor's opening message is the requested Persian introduction (also used for spoken read-aloud):
  «سلام، من نور هستم. روان‌شناس هوش مصنوعی روان‌پلاس. اینجا می‌تونی با خیال راحت درباره احساسات، نگرانی‌ها و مسائل زندگی‌ات صحبت کنی. من با دقت به حرف‌هات گوش می‌دم. دوست داری از کجا شروع کنیم؟»
  The English line is an optional translation, shown only after switching to English.
- The welcome timestamp shows Persian digits in Persian, and remaining hard-coded English navigation/accessibility labels (`TopNav`, category filters, community tab-list) are localized.
- Added e2e coverage for the Persian first visit, Noor's Persian greeting and the English toggle in `e2e/language.spec.ts`.

### Avatar selection

| Candidate | Source / licence | Evaluation |
| --- | --- | --- |
| **HumanForge 0.9.0 (chosen)** | https://github.com/abdulrehman043/humanforge — code **MIT**, MakeHuman/MPFB assets **CC0-1.0** | Existing realistic-base female model, browser-exportable GLB, ~42.6k triangles, separate eyes/teeth/tongue/brows/lashes/hair, Mixamo skeleton, ARKit-named blendshapes; no account, no paid key. No Persian `AA_VI_*` visemes and fewer than 52 ARKit shapes; not an Iranian scan. |
| Ready Player Me | readyplayer.me — account/API-bound | Stylised proportions, account-bound avatar IDs; weaker realism for this use. |
| Reallusion (Character Creator / ActorCore) | reallusion.com — paid/licence account | High quality but commercial asset/licence needed; not a no-purchase drop-in GLB. |
| MetaHuman (Epic) | Unreal Engine 5.6+ / MetaHuman licence | Best photo-real ceiling, but requires a desktop Unreal pipeline and separate GLB conversion/LOD/texture work; not producible in this phone/Actions environment. Kept as a future upgrade path. |
| Renderpeople free people | renderpeople.com — free commercial use, no account | Real scans, but no documented ARKit/viseme facial rig in the free set; lip-sync would need new shape authoring. |
| Microsoft Rocketbox `Business_Female_01` (previous) | github.com/microsoft/Microsoft-Rocketbox — MIT | Already integrated, ARKit 52 + 5 Persian visemes, but 4.8k vertices/2014 game-resolution mesh with painted eyes/hair; visible low-poly game look. **Kept as fallback.** |

**Choice:** HumanForge 0.9.0 CC0 adult female, configured as Noor (dark natural hair and brows, brown eyes, olive skin tint, charcoal professional double-breasted suit). Iranian features are approximated through HumanForge's supported ethnicity mix, skin tint and detail sliders; the model is not claimed to be a scan of an Iranian person.

### Avatar pipeline and integration

- `scripts/humanforge-page.mjs` builds the configured avatar in a real browser and exports the GLB with `exportHumanGLB`; `scripts/humanforge-export.mjs` drives headless Chromium and writes the GLB, review renders and build report.
- `.github/workflows/noor-humanforge-build.yml` runs the export deterministically on GitHub Actions from pinned HumanForge assets (commit `b629cbc`) and commits:
  - `public/models/ravanplus-noor-hf.glb` — 2.97 MB, 42,594 triangles, 9 meshes/primitives, 34 ARKit-mapped blendshapes, 1024/512 textures, 468 skin joints across per-mesh skins;
  - `docs/noor-hf-front.png`, `docs/noor-hf-bust.png`, `docs/noor-hf-back.png`, `docs/noor-humanforge-build-report.json`, `docs/noor-humanforge-asset-gate.txt`.
- `src/three/avatar/psychologist.ts` now loads `ravanplus-noor-hf.glb` first, keeps Rocketbox lite/HD as first fallback and the previous CC0 Grab3D woman as last fallback. HumanForge materials are tuned for skin/eyes/hair/clothes, unused morph targets are pruned, and Mixamo bone aliases were added. The T-pose is converted at runtime into a natural relaxed pose by aiming upper arms and forearms at hanging directions rather than fixed Euler angles (the latter folded the hands in front of the body).
- `src/three/consult/ConsultantAvatar.tsx` drives the new rig with its ARKit mouth shapes: blink, brows, eye-wide/squint, jawOpen, mouthSmile, mouthPress, mouthFunnel/Pucker/Stretch/LowerDown/UpperUp/Close. Persian vowel visemes map onto these standard shapes; Rocketbox's real `AA_VI_10..14` path is unchanged.
- `src/three/rooms/characters.tsx` keeps the same Noor across all eight clinic rooms and avoids double-applying arm rotations to the HumanForge rig.
- Voice provider, Persian Edge voice `fa-IR-DilaraNeural`, Web Audio lip-sync architecture, QA panel (hidden unless `?qa=voice`), accounts, conversations, therapist directory, booking and clinic UI remain intact.

## 2. Verification

| Acceptance area | Result | Evidence |
| --- | --- | --- |
| Persian initial language, RTL, no auto English/German | **PASS (automated + live check)** | `e2e/language.spec.ts` first-visit test; live `#/chat` opened from the deployed site shows right-to-left Persian with Noor's Persian greeting and Persian time «۰۹:۰۰»; code audit of `readStoredLang`/`index.html`; build/lint/unit tests. |
| Welcome fully Persian (display + spoken text) | **PASS (automated + live check)** | New e2e greeting test; live deployed chat text matches the requested Persian greeting; English is shown only after the language switch. |
| Natural Iranian Persian voice `fa-IR-DilaraNeural` preserved | **PASS (config + automated playback)**; human listening this turn **NOT DONE** | `wrangler.toml`, `server/tts.ts` unchanged; Voice QA workflow passed; `docs/noor-voice-qa-final-report.md` holds prior iPhone Safari audio checks. |
| Realistic Iranian-looking avatar | **PARTIAL (visually inspected)** | Review renders `docs/noor-hf-front.png` / `docs/noor-hf-bust.png`, app renders `visual-review/chat-hologram-mobile-390.png`, `chat-face-mobile-390.png`, `chat-full-mobile-390.png`, `chat-consult-mobile-390.png`, and a clinic room render (`visual-review/room-individual-therapy.png`) were inspected. It is clearly an adult female with dark hair/brows, brown eyes, olive skin and a professional dark suit, the T-pose was corrected to relaxed arms at her sides, and geometry is much higher-resolution than Rocketbox. It remains a MakeHuman CG character (smooth, slightly uncanny, alpha-card hair) rather than MetaHuman-grade photorealism and is not an Iranian scan. |
| Lip-sync and mouth/face movement on the new rig | **PARTIAL (wired + automated state test; no live video inspection)** | ARKit mouth-shape driving added; Voice QA e2e "real RMS, lip motion and timings" passed with the new GLB; static screenshots cannot prove motion timing visually. |
| iPhone Safari + Android Chrome performance | **NOT TESTED on physical devices this turn** | CI SwiftShader report (`docs/noor-performance-report.json`, `nodeLevel: hf`): mobile chat 17.2 fps vs 19.6 before (software renderer), desktop chat 12 vs 10.2, consult 18.6 vs 15.4; JS heap lower (32 MB vs 61 MB mobile chat). CI numbers are not phone measurements. Prior real-device report covered voice only. |
| Existing features still work | **PASS (automated)** | Deploy build job passed (`npm run lint`, `npm test`, `npm run build`); full Playwright e2e suite passed (11m39s, job `164695814377`) including the new Persian greeting test, voice QA, consultation and rooms; visual review shots passed (job `164696851564`). Eight-room checks pass and clinic room renders (`room-individual-therapy.png`, `desktop-child-adolescent.png`) were inspected. |

### Live site and assets

- Live app: https://hrshahravi.github.io/Hamid-ravanplus/
- Chat: https://hrshahravi.github.io/Hamid-ravanplus/#/chat
- Worker (unchanged): https://ravanplus-chat.hrshahravi.workers.dev

### Key commits

- `42ad0ea` — Persian-first Noor welcome and localized labels/tests.
- `3fed53f` — HumanForge export pipeline, loader and ARKit lip-sync adapter.
- `1811a4c` — generated CC0 HumanForge Noor GLB and report previews.
- `e693195` — refined avatar configuration (lighter olive skin, softened mouth, charcoal suit).
- `5d4b43f` / `ebbd824` — natural relaxed arm pose for the Mixamo rig and room pose adjustment.
- `2ca926a` / `fc0c004` — consultation e2e watches `ravanplus-noor-hf.glb`; final green verification run.

## 3. Final verification runs

- Deploy build (`npm run lint`, `npm test`, `npm run build`): PASS.
- Full Playwright E2E suite: PASS (11m39s, job `164695814377`).
- Visual review render suite: PASS (10m22s, job `164696851564`).
- Voice QA workflow: PASS (earlier job `164677046760` on the same HumanForge GLB).
- Live site opened in a browser at `#/chat`: Persian RTL UI, Noor's Persian welcome and Persian time confirmed.

## 4. Constraints and limitations

- No paid service, API key or account was added. Build runs on GitHub Actions; assets come from pinned public CC0/MIT HumanForge repository content.
- No Worker, Petros prompt/engine, account, booking or therapist-directory logic was changed.
- Remaining visual gap: HumanForge has 34 ARKit-mapped blendshapes, not full ARKit 52, and no Persian consonant visemes; the five Persian vowel visemes are approximated with standard jaw/lip shapes. MetaHuman remains the route to true photorealism.
- Android Chrome and real-device frame rate for the new avatar were not tested here.
