# Noor hologram avatar and one-tap microphone permission

This report covers the follow-up change after the Persian-first / HumanForge mission.

## 1. Noor as a 3D digital-woman hologram

- The realistic human skin/hair look was replaced with an intentional holographic style because the MakeHuman face texture still read as CG/uncanny.
- New `src/three/avatar/hologram.ts` builds the holographic material: translucent cyan/teal surface, bright Fresnel rim, horizontal scan lines, slow vertical sweep, digital glitch band, faint grid, and texture-luminance detail for facial features while keeping texture alpha for the hair/brow/lash cards.
- `src/three/avatar/psychologist.ts` applies the hologram material to every Noor mesh (HumanForge, Rocketbox and fallback), so the chat page, consultation page and all eight clinic rooms show the same digital Noor. Skinning, skeleton, facial blendshapes, expressions and Persian lip-sync are unchanged.
- `src/three/consult/ConsultantAvatar.tsx` adds an animated holographic projector ring at the base, a cyan glow/scan-line stage overlay and a hologram-style still card for reduced-motion/WebGL-unavailable visitors; the scan-line clock is updated each frame there and in `src/three/rooms/characters.tsx`.
- The HumanForge model configuration was refined (`scripts/humanforge-page.mjs`) for a slimmer oval face, larger eyes, narrowed nose and softer mouth, and rebuilt by the `noor-humanforge-build` workflow into `public/models/ravanplus-noor-hf.glb` (2.97 MB, 42,594 triangles, 34 ARKit-mapped expressions, CC0/MIT).

## 2. One-tap microphone permission

- `src/voice/useSpeechVoice.ts` now requests microphone permission explicitly with `navigator.mediaDevices.getUserMedia({ audio: true })` inside the first microphone tap, releases the temporary stream immediately, and then starts speech recognition automatically. The visitor no longer needs a second tap after allowing the browser prompt. Once granted, later taps skip the permission request.
- Added `requestingPermission` state to the voice API and localized status text in `src/components/CompanionChatPage.tsx` and `src/components/ConsultationPage.tsx`; pressing the microphone again while the prompt is open cancels the request, and a denied/busy/not-found error is reported with the existing localized messages.
- Added Playwright coverage in `e2e/chat.spec.ts` proving one click triggers one permission request and one recognition start.

## 3. Verification

- Deploy build, lint and unit tests: **PASS** (job `164731746212`).
- Chat visual render suite: **PASS** (job `164731746034`); screenshots inspected at close face, chat bust, consultation, full-body and a clinic-room view: Noor renders as a translucent cyan digital-woman hologram with her rig, suit and hair intact and no shader errors.
- Full Playwright E2E suite: **PASS** — 108 passed, 2 skipped (12.9m, job `164731745369`), including the new one-tap microphone test ("one tap asks for microphone permission and starts listening immediately", passed in 6.0s), reduced-motion hologram still card, consultation and eight-room checks.
- Voice QA panel remains hidden from normal visitors and its playback/lip-motion test passed in the same suite.
- Real physical iPhone/Android permission-prompt behavior was not re-tested on device here; the browser API path (`getUserMedia` then `SpeechRecognition.start`) and the automated stub test are verified.
- CI SwiftShader performance report (`docs/noor-performance-report.json`): mobile chat 17.4 fps, JS heap 32 MB, no errors; physical-device frame rate is still unmeasured.

## 4. Key commits

- `80e9131` — holographic digital-woman Noor and one-tap microphone permission.
- `c5d1039` — refined Noor face proportions and softened hologram shading.
- `47e61c6` — rebuilt CC0 HumanForge Noor GLB from the refined configuration.
- `0e5b920` — shared hologram clock note and final render run.

Live app: https://hrshahravi.github.io/Hamid-ravanplus/#/chat
