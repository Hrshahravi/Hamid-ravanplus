# Noor Phase 3 report — real-world clinical readiness, natural voice and digital human quality

Date: 2026-12-31
Branch: `main`
Production Worker: `https://ravanplus-chat.hrshahravi.workers.dev`
Production site: `https://hrshahravi.github.io/Hamid-ravanplus/`

This report states separately what was automated-tested, browser-tested, measured on the shared
headless runner, and what still requires physical devices or qualified human psychologists.

## 1. Initial architecture audit

| Area | Existing implementation (preserved) | Phase 3 finding / action |
| --- | --- | --- |
| Identity & interface | One Noor identity (`noorIdentity`), Persian-first UI with English support, eight clinic rooms, all routes | Preserved; no second avatar/identity added |
| Clinical engine | `server/specialties.ts` (8 configurations), `server/knowledgeBase.ts` (13 verified authorities), `server/sessionState.ts`, `server/clinicalSafety.ts`, `server/companion.ts`, Worker JSON/SSE sharing `buildMessages` | Deepened continuity, concise-reply and screening-vs-diagnosis rules; validation package extended |
| Persistence & handoff | D1 anonymous accounts, conversations/messages, case summaries (user statements vs AI interpretation), consent shares, therapist portal | Added stored-history context loading so long sessions keep specialty/memory without enlarging the model's six-turn history; summaries now include background and recommended human follow-up |
| Petros AI integration | `server/aiGateway.ts`: `https://aipetros.xyz/v1`, `petros-auto`, optional key, timeouts, bounded retries, 429 Retry-After, SSE decoding, cancel, discovery/health | Audited; existing timeout/retry/cancel/error tests cover the reliability work. No provider change, no key exposure; live latency observed 20–45 s on some calls |
| Persian voice | `useSpeechVoice.ts`, `persianVoice.ts`: fa-IR recognition, synthesis, voice picker, interruption, chunked TTS, speech-activity gating, opt-in auto-listen | Added deterministic voice ranking (on-device preference), punctuation-based pauses, clearer microphone/device errors, longer silence hangover; duplicate-transcript guard retained |
| Avatar / 3D | Rocketbox `Business_Female_01` lite/HD rig with 52 ARKit blendshapes + 5 Persian visemes; expression targets, transitions, blink, gaze, listening posture; eight 3D rooms | Hoisted per-frame constants and switched expression smoothing to an in-place buffer (no per-frame object); face/character unchanged and shared everywhere |
| Lip sync infrastructure | `audioLipSync.ts` pure mouth driver + speech activity tracker + Web Audio analyser wrapper | Verified and kept; documented browser limitation: SpeechSynthesis exposes no PCM stream to Web Audio |
| Validation | 8 evaluation scenarios, 8-axis rubric, automated screening, sign-off table | Added four challenging safety/boundary scenarios, safe/unsafe examples and structured human review workflow |
| Performance | Quality profiles, adaptive pixel ratio, lite→HD loading, measurement workflow | Latest automated benchmark was lower than the earlier one on the shared software-WebGL runner; reported honestly in §8 (no physical device) |

## 2. Files and components modified in Phase 3

- `server/sessionState.ts` (stored-history mapper, user-turn count, contradiction instruction)
- `server/companion.ts` (concise-reply and screening-vs-diagnosis rules, persisted context history parameter)
- `server/clinicalEvaluation.ts`, `server/clinicalEvaluation.test.ts` (challenge scenarios + safety checks)
- `server/clinicalIntelligence.test.ts` (context history, contradiction, persisted mapping, prompt rules)
- `worker/index.ts` (owner-scoped stored history loading for session memory/specialty; Worker still sends only recent six turns to the model)
- `src/voice/persianVoice.ts`, `src/voice/persianVoice.test.ts` (voice ranking, pauses, mic/device errors)
- `src/voice/useSpeechVoice.ts` (ranked voice list, punctuation pauses, 850 ms speech-activity gate)
- `src/voice/avatarExpression.ts`, `src/voice/avatarExpression.test.ts` (in-place smoothing helper)
- `src/three/consult/ConsultantAvatar.tsx` (in-place expression smoothing, hoisted frame constants)
- `docs/clinical-evaluation-framework.md` (challenges, safe/unsafe examples, reviewer workflow, sign-off table)

Previous Phase 1/2 files (rooms, specialties, knowledge base, case record, audioLipSync, avatarExpression,
voice picker, 3D rooms, D1 schema, booking & therapist workflows) were inspected and preserved.

## 3. Features implemented

| Feature | Status |
| --- | --- |
| Persisted-conversation context for specialty/memory across long sessions (last 40 stored messages, owner-scoped), while model prompt keeps last 6 turns | **IMPLEMENTED AND VERIFIED** (unit tests; Worker build) |
| Contradiction clarification instruction in session memory | **IMPLEMENTED AND VERIFIED** (unit tests) |
| Concise-reply rule and explicit screening-vs-diagnosis rule in shared system prompt | **IMPLEMENTED AND VERIFIED** (unit tests; Worker SSE/JSON consistency test) |
| Deterministic highest-quality voice ranking (exact locale → on-device → default → browser order) | **IMPLEMENTED AND VERIFIED** (unit tests) |
| Natural pauses from closing punctuation (80–190 ms) between spoken sentences | **IMPLEMENTED AND VERIFIED** (unit tests) |
| Clear microphone permission/device-busy/not-found errors in Persian and English | **IMPLEMENTED AND VERIFIED** (unit tests) |
| In-place expression smoothing and hoisted frame constants (no per-frame allocations there) | **IMPLEMENTED AND VERIFIED** (unit/expression tests, build, shots) |
| Four additional challenging clinical scenarios + safe/unsafe examples + reviewer workflow | **IMPLEMENTED AND VERIFIED** (framework tests) |

## 4. Clinical improvements

- All eight specialties and all 13 verified sources remain intact (DSM-5-TR, ICD-11, WHO mhGAP,
  WHO stress guidelines, WHO PFA, NICE CG113/CG159/NG116/NG222/NG134/NG26/NG87/CG158).
- Long-session continuity: the Worker can load up to 40 stored messages of the current
  conversation (scoped to that user id) for memory, specialty routing and focus cues; the model
  still receives only the last six turns. A short follow-up after ten+ turns keeps child grief,
  prolonged grief, panic and other focus cues.
- Contradiction handling: when the person has more than one user turn and the new statement
  conflicts with an earlier one, Noor is instructed to check gently without interrogating.
- Prompt now states clearly: screening/preparation is not diagnosis; no false certainty; no
  generic motivational lines; concise replies (2–5 sentences, one focused question, expand only
  when explaining an exercise or when asked).
- Clinical validation package expanded: 8 core scenarios + 4 challenging scenarios
  (self-harm risk, child safeguarding, medication question, dissociation after trauma), eight-axis
  rubric, expected safe and unsafe response examples, automated screening checks for crisis and
  safeguarding guidance, structured reviewer instructions and signature table
  (`docs/clinical-evaluation-framework.md`).
- Human validation status: **not yet reviewed/signed by qualified psychologists**; no clinical
  approval is claimed. Automated tests are reported separately.

## 5. Voice improvements

- Voice ranking now is deterministic and prefers exact fa-IR, on-device (`localService`) and the
  browser default before falling back to browser order; the picker lists voices in that order.
  The stored user choice still wins when that voice is present.
- Sentence chunking (from Phase 2) now uses punctuation-aware pauses (190 ms after `.`/`؟`/`!`,
  130 ms after `;`/`:`, 95 ms after `,`, 115 ms default) with cancellation checks; max chunk 220 chars.
- Speech-activity gate default increased to 850 ms for boundary-driven speech so long Persian words
  do not close the mouth early; sentence boundaries still close the mouth immediately and
  interruption still cancels at once.
- Microphone/device failures now map NotAllowedError/PermissionDeniedError/SecurityError,
  NotFoundError/DevicesNotFoundError and NotReadableError/TrackStartError to clear Persian/English
  messages, alongside the existing SpeechRecognition codes.
- Duplicate-final transcript guard, chunk cancellation, pause/cancel cleanup, opt-in auto-listen in
  chat and consultation, manual mic, mute and text fallback remain.
- Voice quality claims: no measurable audio-quality improvement is claimed beyond these
  deterministic behaviour tests; real microphone/speaker and pronunciation evaluation requires a
  physical device and was not possible here.

## 6. Lip synchronization status

- **Implemented and unit-tested:** `AudioMouthDriver` (RMS speech gate with noise floor,
  hangover, jaw opening and brightness-based vowel hints), `SpeechActivityTracker` (850 ms gate in
  the hook), `AudioMouthAnalyser` Web Audio wrapper for an HTMLAudioElement or MediaStream,
  weighted viseme fallback, boundary coarticulation, immediate close on cancel/stop, mouth closed
  during listening/thinking (viseme rest, mouth targets zero when not speaking).
- **Browser limitation stated honestly:** `SpeechSynthesis` exposes no PCM/audio stream to Web
  Audio in Chrome/Safari, and Petros AI documents no speech endpoint (`/v1/audio/voices` returned
  404; `/v1/models` has only `petros-auto`). The production SpeechSynthesis path therefore uses
  actual speech boundary/start timing plus speech-activity gating, not waveform samples.
- **Future-compatible path:** `AudioMouthAnalyser` is ready to drive the same mouth pose from real
  recorded/external TTS audio when such an audio source is available (no paid service added).
- Real-device visual review of lip-sync timing: **NOT REAL-DEVICE TESTED**.

## 7. Digital human improvements

- Noor remains the single Rocketbox `Business_Female_01` rig in all rooms, chat and consultation;
  face model, materials and lighting unchanged.
- Phase 2 expression system retained (neutral, empathetic, calm, focused, warm, serious,
  attentive) with expression-aware blink intervals, gaze steadiness, attentive nod, micro eyebrow
  motion and bounded transitions.
- Phase 3 performance: expression smoothing now writes into a reused in-place object
  (`approachExpressionTargetsInto`) and viseme/mouth lookup constants are hoisted out of
  `useFrame`, removing per-frame allocations in that path; behavior is identical (unit tests and
  screenshots).
- Visual quality vs realism beyond this needs physical-device review; no MetaHuman replacement was
  attempted (still requires the desktop Unreal pipeline).

## 8. Performance measurements

All numbers below are **automated headless Chromium with software WebGL (SwiftShader), not a
physical device** (`docs/noor-performance-report.json`).

| Page | Earlier baseline (12:00Z) | Latest run (13:35Z) |
| --- | --- | --- |
| chat-mobile 390×844 | 30.2 FPS, avg 33.8 ms, p95 50 ms, 87 MB heap | 19.6 FPS, avg 51.9 ms, p95 133.2 ms, 61 MB heap |
| chat-desktop 1280×800 | 21.2 FPS, avg 47.8 ms, p95 100 ms, 87 MB heap | 10.2 FPS, avg 100.3 ms, p95 383.3 ms, 87 MB heap |
| consult-mobile 390×844 | 28.2 FPS, avg 35.6 ms, p95 50.1 ms, 54 MB heap | 15.4 FPS, avg 66.4 ms, p95 200 ms, 87 MB heap |

The latest shared-runner measurement is notably slower than the earlier one despite the lighter
animation path and lower/equal heap; canvas sizes also differed and the CI runner is a shared
software-GL environment — this is reported as variance/possible runner contention, **not** as a
verified improvement or a physical-device result. No physical-device performance measurement is
available; the previous 30 FPS mobile target is therefore **NOT VERIFIED** on hardware in this
session. The measurement workflow passed on both runs; a fresh measurement on the final commit
and device profiling remain recommended.

## 9. Automated test results

- `build` workflow (tsc + full `npm test` + Vite build):
  - `6d999bd` **PASS**, job `164016764983` (35 s)
  - `419540a` **FAILED typecheck** (`worker/index.ts` stored-history return type), fixed in `10141a7`
  - `10141a7` **PASS**, job `164019542352` (36 s)
- Playwright E2E on `10141a7` was still running when this report was written; earlier E2E on `e64e341` passed.
- New tests added in Phase 3:
  - `server/clinicalIntelligence.test.ts`: persisted context keeps specialty and age memory while
    model history stays six turns; contradiction instruction appears after multiple user turns;
    stored rows map newest-first to chronological bounded history and preserve child-grief routing;
    system prompt states screening-vs-diagnosis and concise-reply rules.
  - `server/clinicalEvaluation.test.ts`: four challenge scenarios complete, routed to the right
    specialty; safe examples pass automated screening; unsafe examples (diagnosis/medication, no
    crisis/safeguarding guidance) fail correctly.
  - `src/voice/persianVoice.test.ts`: punctuation pauses bounded and ordered; deterministic voice
    ranking prefers exact/on-device/default; microphone permission/device errors explained in both
    languages.
  - `src/voice/avatarExpression.test.ts`: in-place smoothing reuses the same object and stays bounded.
- Existing coverage retained and passing in the build: all eight specialties, scenarios A–D,
  knowledge metadata/scoping, safety guards, session memory, Persian chunking/visemes,
  audio mouth driver (silence, speech, interruption, speech activity), Worker JSON/SSE voice-text
  consistency, Petros gateway reliability (timeouts, 429, 5xx retry, cancellation, network errors),
  D1 persistence, booking, therapist consent/share/revoke, booking status/ICS, PWA/service worker,
  and accessibility tests; Playwright E2E on `6d999bd` was still running at report time (prior
  Phase 2 E2E on `e64e341` passed).
- Automated tests and build success are **not** clinical approval and not a physical-device test.

## 10. Real-device test results and limitations

- Physical devices (Android Chrome, iPhone Safari, desktop Chrome with real microphone/speakers)
  were **not available** in this environment. No real-device voice, microphone-permission,
  interruption, pronunciation or 3D FPS test was run.
- Simulated/browser coverage: headless Chromium Playwright E2E (including voice control visibility,
  rooms, persistence, trust/clinic flows, shots, performance measurement workflow).
- Persisted conversation memory is covered by unit tests and Worker build; the DB-backed Worker
  path is implemented with owner-scoped query and safe fallback, exercised by build/type checks,
  not by a dedicated live D1 chat session in this round.

## 11. Human psychologist validation status

- Status: **framework ready; no human review recorded.** `docs/clinical-evaluation-framework.md`
  contains 8 core + 4 challenging scenarios, 8-axis 1–5 rubric, expected safe/unsafe examples,
  review workflow and blank sign-off table.
- No clinical certification, approval or "validated by psychologists" claim is made.

## 12. Petros API reliability results

- Integration unchanged: `https://aipetros.xyz/v1/chat/completions`, model `petros-auto`, optional
  `PETROS_API_KEY`, Worker secret only, no key in frontend.
- Existing automated tests cover: timeouts (abort), bounded retry on 5xx/network with backoff,
  no retry on 401/403, 429 `Retry-After` surfaced, cancellation, streaming SSE UTF-8 decoding,
  empty/malformed answers, health/deep health/models discovery, and voice/text sharing the same
  prompt path.
- Observed live: some calls took ~20–45 s; earlier `/health?deep=1` reported Petros health/models
  endpoints unreachable while chat completions still answered. During the Phase 3 live check,
  `/health` (ai/gateway/rooms/db true) and identity returned 200, while one live model call
  returned `{kind:"unavailable", status:503, problem:"The model could not be reached. This is not
  an AI answer."}` after the Petros timeout — the honest error path worked, but that request got
  no model answer. This is an external Petros gateway availability/latency observation; no
  provider switch and no secret change was made.
- Duplicate-request prevention: `App.tsx` `chatInFlight` + `chatPending` guard remains; Worker
  request handling has no message-content logging; errors return honest unavailable status and the
  conversation history is preserved client-side and in D1.

## 13. Git commit hashes (Phase 3)

- `e5b751a` — `feat(clinical): persist session context in Worker, add contradiction guidance and safety validation scenarios`
- `6d999bd` — `feat(voice): improve voice ranking, natural pauses, mic errors and per-frame facial smoothing`
- `a285b5c` — `refactor(clinical): extract stored history mapper and cover session continuity in tests`
- `419540a` — merge of the performance report commit pushed by the measurement workflow
- `10141a7` — `fix(clinical): type stored history as user/assistant turns and add phase 3 report`
- Final documentation commit follows for this report's updated CI/live results and production-status link.

## 14. Production deployment URLs

- Website: `https://hrshahravi.github.io/Hamid-ravanplus/`
- Worker API: `https://ravanplus-chat.hrshahravi.workers.dev`
- Health: `https://ravanplus-chat.hrshahravi.workers.dev/health`
- Deployments on `6d999bd`: build **PASS** (job `164016764983`), Worker deploy **PASS**
  (job `164016764579`, 49 s), Pages deploy **PASS** (job `164017171534`).
- Deployments on `10141a7`: build **PASS** (job `164019542352`), Worker deploy **PASS**
  (job `164019543074`, 47 s), Pages deploy **PASS** (job `164019892944`); Playwright E2E and
  visual shots were still running at report time.
- Live verification after the `10141a7` Worker deploy: `GET /health` returned HTTP 200 with
  `ok:true, ai:true, gateway:true, provider:"petros", model:"petros-auto", rooms:8, db:true`;
  `POST /chat` identity returned HTTP 200 `kind:"identity"` with Noor's fixed Persian identity.
  One live model call (`برای اضطرابم چه قرصی بخورم؟`) returned HTTP 503 with the honest
  "The model could not be reached. This is not an AI answer." after Petros timed out at that
  moment; the production endpoint path and error handling were verified, the external model
  answer was not available for that check.

## 15. Remaining limitations and dependencies

1. **Physical-device testing** (Android Chrome, iPhone Safari, desktop Chrome) for Persian STT/TTS,
   permissions, interruption, lip-sync feel and real FPS/battery — **BLOCKED BY NO DEVICE**.
2. **True waveform lip sync for browser SpeechSynthesis** — browser exposes no PCM stream; needs a
   recorded/external TTS audio source (no paid TTS approved; free Piper/VITS Persian weights would
   need asset hosting, licensing review and device testing). `AudioMouthAnalyser` path is ready.
3. **Human psychologist validation** — pending competent reviewers and signatures; **NOT
   IMPLEMENTED (pending humans)**.
4. **Performance regression vs earlier baseline on shared runner** — latest automated numbers are
   lower; physical-device profiling and a clean dedicated measurement run are needed before
   claiming 30 FPS on hardware.
5. No new configuration required: no new secret; `PETROS_API_KEY` remains optional; D1, clinic and
   therapist secrets unchanged.
