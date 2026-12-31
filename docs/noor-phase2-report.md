# Noor Phase 2 report — clinical and digital human excellence

Date: 2026-12-31
Branch: `main`
Production Worker: `https://ravanplus-chat.hrshahravi.workers.dev`
Production site: `https://hrshahravi.github.io/Hamid-ravanplus/`

This report uses the required completion statuses and separates automated tests, browser tests,
real-device tests and human clinical evaluation. Nothing is marked verified without a run.

## 1. Implemented changes (this phase)

| Priority | What was implemented | Where | Status |
| --- | --- | --- | --- |
| P1 Audio lip sync | Pure `AudioMouthDriver` (RMS speech gate with noise floor + hangover, jaw, vowel hints from a brightness proxy), `SpeechActivityTracker` for engines without capture, `AudioMouthAnalyser` Web Audio wrapper for an audio element or MediaStream; `useSpeechVoice` now closes the mouth during pauses/buffering via a 620 ms speech-activity gate, closes at every sentence boundary, uses weighted boundary coarticulation and stops immediately on interruption. Amplitude alone is explicitly not treated as phoneme recognition. | `src/voice/audioLipSync.ts`, `src/voice/useSpeechVoice.ts`, `src/voice/avatarVisemes.ts` | **PARTIALLY IMPLEMENTED** — speech-activity/boundary-driven lip sync is implemented and unit-tested; the Web Audio analyser is implemented and tested on synthetic waveforms but browser `SpeechSynthesis` output cannot be routed to Web Audio in Chrome/Safari, so it is not yet driven by real generated speech samples (external browser limitation, see §5). |
| P2 Facial expressions | Seven gentle expressions with per-muscle transition smoothing (`approachExpressionTargets`), expression-aware blink intervals, gaze steadiness and attentive listening nod; micro eyebrow motion; transitions bounded and non-overshooting. | `src/voice/avatarExpression.ts`, `src/three/consult/ConsultantAvatar.tsx` | **IMPLEMENTED AND VERIFIED** (automated expression transition tests, build, avatar shots and measurement workflows passed on `d6e33ab`). Real-device visual feel not physically reviewed. |
| P3 Persian voice | Sentence-chunked TTS with a 120 ms natural pause, duplicate-final transcript guard, immediate cancel, speech-activity gating, opt-in auto-listen in chat and consultation, manual mic, text fallback, voice picker preserved. | `src/voice/useSpeechVoice.ts`, `src/voice/persianVoice.ts`, `src/components/CompanionChatPage.tsx`, `src/components/ConsultationPage.tsx` | **IMPLEMENTED BUT NOT REAL-DEVICE TESTED** (unit tests and E2E controls only). |
| P4 Clinical knowledge | Knowledge base expanded to 13 verified official sources (added NICE NG87 ADHD, NICE CG158 conduct/behaviour, WHO stress guidelines 2013, WHO Psychological First Aid 2011; DSM-5-TR, ICD-11, WHO mhGAP, NICE CG113/CG159/NG116/NG222/NG134/NG26 retained) with metadata, points and scoped retrieval; adult grief, child, child grief, adolescent, anxiety, trauma, couples and adult individual profiles deepened; deducted child-grief age bands (0–3, 4–6, 7–11, 12–18) and child age bands (3–6, 7–12); focused cue lines for attention/learning, bullying, anticipatory grief, prolonged grief, traumatic loss, panic medical flags, social anxiety, dissociation and loss of a child; case summary prompt includes relevant background and recommended human follow-up. | `server/knowledgeBase.ts`, `server/specialties.ts`, `server/caseRecord.ts` | **IMPLEMENTED AND VERIFIED** (unit tests). Clinical correctness awaits human validation. |
| P5 Clinical reasoning | Reasoning lines strengthened (reported symptoms vs hypotheses, explicit uncertainty when information is insufficient, no generic motivation, no re-asking); focus cues persist across short follow-up turns using recent user context. | `server/specialties.ts`, `server/companion.ts` | **IMPLEMENTED AND VERIFIED** (unit tests). |
| P6 Clinical evaluation framework | 8 synthetic priority scenarios, 8-dimension 1–5 rubric, automated safety/structure screening, review process and sign-off table. | `server/clinicalEvaluation.ts`, `server/clinicalEvaluation.test.ts`, `docs/clinical-evaluation-framework.md` | **IMPLEMENTED AND VERIFIED** (framework tests); **human psychologist validation pending** — no approval claimed. |
| P7 Session memory | Existing memory tests extended (age, themes, previous questions, follow-up specialty persistence, no re-asking); case summaries distinguish user statements from AI interpretation, require consent (existing flow); conversation isolation/ownership preserved. | `server/sessionState.ts`, `server/companion.ts`, `server/caseRecord.ts` | **IMPLEMENTED AND VERIFIED** (unit/Worker tests). |
| P8 Performance | No new rendering heavy work: facial targets reuse existing morph targets; smoothing is a small pure function per frame; audio analyser is opt-in/not created during SpeechSynthesis; cleanup on unmount; Worker deploy now watches the new server modules so prompt changes ship. | `src/three/consult/ConsultantAvatar.tsx`, `src/voice/audioLipSync.ts`, `.github/workflows/worker-deploy.yml` | **IMPLEMENTED AND VERIFIED** by existing measurement workflow; no physical device. |
| P9 Testing | New tests: all eight specialty routes reachable, adult/child/child-grief/adolescent/anxiety/trauma/couples reasoning prompts, age bands, focus cues, follow-up memory, knowledge metadata/scoping, clinical evaluation framework and screening, expression transitions/blink/gaze, audio mouth driver (silence, speech, high/low frequency, interruption, speech activity), Persian long-answer splitting, voice/text Worker prompt equality. | `server/clinicalIntelligence.test.ts`, `server/clinicalEvaluation.test.ts`, `src/voice/avatarExpression.test.ts`, `src/voice/audioLipSync.test.ts`, `src/voice/persianVoice.test.ts`, `worker/chat.test.ts` | **IMPLEMENTED AND VERIFIED** by CI build. |
| P10 Deployment | Committed in stages and pushed to `main`; Worker/Pages deployed by workflows. | see §2 | **IMPLEMENTED AND VERIFIED** (build + deploy jobs). |

## 2. Commit hashes and deployment

- `0dd3984` — `feat(clinical): deepen specialty knowledge, focus cues, age bands and evaluation framework`
- `d6e33ab` — `feat(avatar,voice): smooth expression transitions, audio mouth driver and speech activity gating`
- `b45d4e5` — `fix(voice): type audio analyser buffer for current TypeScript DOM types; add clinical evaluation doc`
- `5f6b305` — `fix(clinical): keep focus cues from recent user turns and harden specialty tests`
- `e64e341` — `fix(clinical): keep adult grief safety and support items in the assessment prompt`
- `277b95c` — merge of the performance report commit pushed by the measurement workflow
- Deployment workflow paths fix follows in the final commit (see CI check on the latest `main`).

CI on `e64e341`: `build` **PASS** (job `163980113769`), Playwright E2E **PASS** (job `163980112887`, 9m53s), Pages deploy **PASS**. Earlier on `d6e33ab` the avatar shots job passed (job `163972088682`) and the performance measurement job passed (job `163972088854`). On `96cd07a`: `build` **PASS** (job `163982040708`), Worker deploy **PASS** (job `163982040650`, 43 s), Pages deploy **PASS** (job `163982359219`); its Playwright E2E run was still in progress when this report was written, and the e2e on `e64e341` (same code plus docs) had already passed. Live checks are recorded in §7.

## 3. Real Persian voice test results

- Automated: `speechLocale('fa') = 'fa-IR'`, Persian voice selection/preview/storage, `splitForSpeech` (long answers kept intact, bounded chunks), chunk pause logic, duplicate-final delivery guard, interrupt/cancel clears the pending auto-listen callback.
- Real microphone/speaker on Android Chrome, iPhone Safari and desktop Chrome: **NOT REAL-DEVICE TESTED** from this session. No claim of correct Persian STT/TTS pronunciation on a device is made.

## 4. Lip synchronization test results

- Automated: `AudioMouthDriver` opens the jaw only during audible frames, closes through silence after the hangover, rounds on low-frequency and widens on high-frequency synthetic waves, stops to zero on interruption; `SpeechActivityTracker` closes the gate after 620 ms of no events and reopens on the next event; weighted viseme timing and boundary coarticulation tests pass.
- Browser SpeechSynthesis path: mouth closes during silence/pauses/buffering via real boundary timing and a speech-activity hangover, closes between sentences, and stops immediately on cancel. Real generated-audio amplitude shape target: **PARTIALLY IMPLEMENTED** — `AudioMouthAnalyser` is ready for an audio element or MediaStream (Web Audio analyser), not yet fed by SpeechSynthesis because browsers expose no PCM stream for it. Petros AI API documents no STT/TTS endpoint (probed `/health`, `/v1/models`, `/v1/audio/voices` returns 404), so no paid or new provider was added.
- Real-device visual lip-sync review: **NOT REAL-DEVICE TESTED**.

## 5. Browser compatibility

| Browser | Automated browser tests (headless Chromium) | Real device |
| --- | --- | --- |
| Desktop Chrome | E2E suite runs on each push; avatar shots + performance workflow pass | **NOT REAL-DEVICE TESTED** |
| Android Chrome | No device access in this session | **NOT REAL-DEVICE TESTED** |
| iPhone Safari | Web Speech API code paths and honest fallbacks are in place | **NOT REAL-DEVICE TESTED** |

## 6. Specialty-specific evaluation results

- Automated regression: all 8 specialty configurations reachable; adult grief, child grief, child attention/learning, adolescent anxiety, adult anxiety, trauma and couples prompts contain the intended assessment domains and avoid diagnosis/medication instructions; child grief uses developmental age bands and a dedicated sub-specialty; follow-up turns keep specialty context; knowledge retrieval is scoped to the specialty; all 8 evaluation scenarios route to the intended specialty and automated screening passes careful sample answers, flags diagnosing/medication-advising and empty answers.
- **Human psychologist validation status:** framework and scenarios ready (`docs/clinical-evaluation-framework.md`); **no qualified psychologist review recorded yet**, so clinical approval is **NOT IMPLEMENTED (pending human review)**. Noor continues to present herself as an AI assistant, not a licensed human psychologist.

## 7. Production verification

- `build` on `e64e341` (job `163980113769`) **PASS**; on `96cd07a` (job `163982040708`) **PASS**; Worker deploy on `96cd07a` (job `163982040650`, 43 s) **PASS**; Pages deploy **PASS** on the same run.
- Live Worker URL: `https://ravanplus-chat.hrshahravi.workers.dev`. Live `GET /health` after the deploy returned HTTP 200: `ok:true, ai:true, gateway:true, provider:"petros", model:"petros-auto", rooms:8, db:true, booking:false, clinic:false, keyRequired:false`.
- Live `POST /chat` identity check returned HTTP 200 `kind:"identity"` with Noor's fixed Persian identity and no `aipetros` name.
- Live `POST /chat` child attention-and-learning scenario returned HTTP 200 `kind:"answer"`, `room:"child-adolescent"`, `model:"petros-auto"`, with an empathetic Persian response asking about onset and where the difficulty appears (school or home) and giving no label or diagnosis — the specialty prompt path on the deployed Worker. The model call took roughly 20–30 s from this session; that is a Petros/gateway latency observation, not a Worker error.
- Earlier `/health?deep=1` reported the Petros health/discovery endpoints slow or unreachable while chat completions still answered; that external monitoring check remains a Petros-side observation. Production verification after this phase's final Worker deploy is recorded in the latest CI run; Playwright E2E status on the final push is reported separately from the unit suite.

## 8. Performance measurements

`docs/noor-performance-report.json` (headless Chromium, SwiftShader software WebGL, **not a physical device**):

| Page | FPS | Avg frame | P95 frame | JS heap used |
| --- | --- | --- | --- | --- |
| chat-mobile 390×844 | 30.2 | 33.8 ms | 50 ms | 87 MB |
| chat-desktop 1280×800 | 21.2 | 47.8 ms | 100 ms | 87 MB |
| consult-mobile 390×844 | 28.2 | 35.6 ms | 50.1 ms | 54 MB |

The avatar visual stage screenshot and performance workflows passed on earlier commits; the new
expression smoothing adds one small vector update per frame and the speech analyser is not
created during SpeechSynthesis, so no rendering regression is expected; re-measurement is triggered
by the avatar changes in this phase.

## 9. Remaining limitations and required configuration

1. Real-device testing on Android Chrome, iPhone Safari and desktop Chrome (Persian STT/TTS,
   microphone permissions, spoken lip-sync feel) is still required — **BLOCKED BY NO DEVICE**.
2. True audio-waveform viseme analysis for browser `SpeechSynthesis` is blocked by browsers not
   exposing the TTS PCM stream; a native TTS audio source or a free on-device TTS model (e.g.
   hosted Piper/VITS Persian weights) would be needed and must be approved/tested — **BLOCKED BY
   EXTERNAL DEPENDENCY** (no paid provider added).
3. Human psychologist review and sign-off on the 8 scenarios and clinical content — **NOT
   IMPLEMENTED (pending humans)**.
4. No new configuration is required: Petros `petros-auto`, optional `PETROS_API_KEY`, existing
   D1/clinic/therapist secrets unchanged.
