# Noor Persian TTS QA and optimization report

Date: 2026-12-31
Repository: `Hamid-ravanplus`
Production site: `https://hrshahravi.github.io/Hamid-ravanplus/`
Production Worker: `https://ravanplus-chat.hrshahravi.workers.dev`
Voice: `fa-IR-DilaraNeural` (Microsoft Edge neural read-aloud, Persian female, free/keyless)
Related report: `docs/noor-persian-tts-report.md`

## 1. Scope and constraints kept

- No paid service, subscription, account or API key was added. The existing keyless Edge voice
  and the provider-independent `server/tts.ts` architecture are kept.
- Petros (`petros-auto`) chat engine, prompts and answer logic were not changed.
- The 3D avatar, scene quality and performance settings were not changed.
- Changes are limited to the speech pipeline, text preparation for speech, tests and QA workflow.

## 2. Defects found and fixes made

### 2.1 Real iOS Safari lip-sync defect (found on the device, fixed)
- **Finding:** on iPhone Safari WebKit, an `AnalyserNode` fed by
  `createMediaElementSource(HTMLAudioElement)` returned **all zeros** while the clip played
  (measured `maxRms = 0` with `currentTime` advancing), whereas an `OscillatorNode` on the same
  device returned `floatRms = 0.282`. With the previous implementation, the mouth would stay
  closed on iPhone even though audio was playing.
- **Fix (`src/voice/audioLipSync.ts`, `src/voice/useSpeechVoice.ts`, commit `e077a5b`):** the
  server voice now decodes each MP3 chunk with `AudioContext.decodeAudioData` and plays it through
  `AudioBufferSourceNode` connected to a new `WebAudioMouth` analyser (real PCM amplitude on iOS
  Safari **and** Chromium). The HTMLAudioElement + `AudioMouthAnalyser` path is kept only as a
  fallback when Web Audio/decode is unavailable.
- **Verified on the iPhone device:** decoded sample `duration 4.68 s`, `24000 Hz`, 1 channel;
  real analyser `avgRms 0.149 / maxRms 0.164` during playback; `source.stop()` stops immediately.
  The HTMLMediaElement analyser returned `0` in the same conditions, confirming the fix was
  necessary rather than cosmetic.

### 2.2 Playback reliability, latency, stop and overlapping
- **Prefetch + decode-ahead:** while a sentence plays, the next sentence is fetched and decoded
  (`prefetchRef` holds at most one job) and its `AudioBlob`/`AudioBuffer` is ready after the
  punctuation pause (80/95/115/130/190 ms). No request is started after stop; pending prefetch is
  aborted and its result ignored by a speech token.
- **Single persistent AudioContext and audio resources:** one AudioContext, one WebAudio mouth and
  one audio element are reused across sentences instead of creating/closing an AudioContext for
  every sentence (less CPU/battery and no iOS audio-session churn). Object URLs and source nodes
  are revoked/disconnected on end or stop. Priming runs only when the configured server voice is
  active (`01cc5d3`), so a device that uses the browser voice or written answers creates no
  AudioContext at all.
- **iOS audio unlock:** `primeVoice()` is called from real user gestures (send, mic, read-aloud
  and hands-free toggles, and the hook's `speak`). It creates/resumes the AudioContext in the
  gesture and plays a 50 ms silent clip once on the persistent audio element for the fallback
  path. Without this, late `play()` calls can be blocked by iOS autoplay policy.
- **Instant stop / no overlap / no replay:** `stopSpeaking` increments the speech token, cancels
  browser synthesis, calls `AudioBufferSourceNode.stop()`, disconnects the source, stops the
  mouth and aborts chunk/prefetch fetches. A new answer interrupts the old one; `onEnd` runs only
  after the last chunk finishes and only if the token is still current. Viseme state updates are
  deduplicated so the page does not re-render for an unchanged mouth shape.
- **Text/answer untouched on TTS errors:** generation/playback failures stay in `ttsProblem`;
  `speak()` never alters or blocks the written answer. `not-configured` switches to the browser
  voice if one exists; otherwise the answer stays written.
- **Weak network / temporary disconnect:** `synthesizeServerSpeech` retries once (400/800 ms
  backoff) on network failure, 5xx (except 501/505), empty audio or non-audio content type; it
  does not loop on `not-configured`, 4xx, timeouts or cancellation. `fetchTtsStatus` is checked
  again after 2.5 s when initially unavailable and when the browser fires `online`; the server
  voice is therefore restored after a temporary network return without reloading.
- **Incomplete audio prevented:** the Edge adapter already rejects a socket close before
  `turn.end`, limits audio to 2 MB and returns typed errors; the client rejects empty/non-audio
  responses and retries once. Every spoken chunk comes from one complete response.

### 2.3 Persian pronunciation, numbers, punctuation and long sentences
- **New `speechTextForTts` (`src/voice/persianVoice.ts`, unit tested):**
  - removes Markdown markers, code fences, lists, links/URLs and emoji before speech;
  - converts Arabic `ي/ك/ى` to Persian `ی/ک/ی`, Arabic-Indic digits and Latin digits to Persian
    digits, `...` to `…`, and removes spaces before punctuation;
  - keeps the Persian half-space (ZWNJ) because it is part of the spelling and pronunciation.
  - The displayed answer text is unchanged; only speech input is cleaned.
- **Server-side sanitising (`server/edgeTts.ts`)** mirrors the Arabic-letter/digit, emoji and
  ellipsis normalisation for Persian and keeps English digits untouched for English speech
  (`73a3014`), while keeping existing XML/control/surrogate safety.
- **Numbers:** `۱۴۰۳` was synthesised as 2.71 s and `۱۴۰۳ تومان` as 3.00 s, compared with
  2.38 s / 2.66 s for `هزار و چهارصد و سه` / `هزار و چهارصد و سه تومان` — the neural voice reads
  Persian digits as a multi-word number, not digit-by-digit. Exact by-ear confirmation remains
  for a human listener (§5).
- **Punctuation and pauses:** sentences are split on `.!؟?؛;:` and long text at word boundaries
  (≤220 chars), with 80–190 ms pauses by closing punctuation (existing unit suite); chunk
  punctuation is preserved in the SSML/Edge request. Sentence chunks join back to the same text.
- **Localized welcome bug fixed (`src/components/CompanionChatPage.tsx`, commit `e4a211b`):**
  the Persian UI displayed a Persian welcome message but read the raw English `msg-welcome` text
  when the read-aloud button was first enabled. `lastAnswerText` now uses the localized Persian
  welcome text so the Persian voice never reads the English welcome by mistake.

### 2.4 Tests added/updated
- `src/voice/persianVoice.test.ts`: speech-text cleanup (Markdown/emoji/URL removal, Arabic
  letters, digits, ZWNJ kept), in addition to existing voice ranking/split/pause tests.
- `src/api/ttsClient.test.ts`: retry once on network/5xx/non-audio, no retry on
  `not-configured`, cancellation during backoff, failed content-type.
- `server/edgeTts.test.ts` / `server/tts.test.ts`: Edge text normalisation and existing config,
  protocol, frame ordering, timeout/cancel tests.
- `e2e/chat.spec.ts`: configured server voice notice; real server-audio playback with WAV stub
  (asserting the answer was cleaned before synthesis, no browser `speechSynthesis` call, state
  becomes speaking then returns to idle); stop/no-replay test; existing no-Persian-voice test.
  `e2e/consult.spec.ts` and the origin-only test also mock `/tts/status` so no stray 404 is logged.
- `.github/workflows/voice-qa.yml`: fast targeted Voice QA browser workflow (Chromium) for these
  four voice tests on top of the full E2E suite.

## 3. Test results

### Automated
- **Typecheck + all unit tests + Vite build: PASS** at `01cc5d3` (job `164638590410`, 28 s) and
  `e4a211b` (job `164632133461`, 34 s). Previous build at `2dd5a1f` (job `164615858277`, 29 s)
  and `e077a5b` (job `164631333765`, 32 s) also passed; all suites include the new
  normalization/retry/audio tests.
- **Voice QA browser suite (Chromium headless): PASS** at `01cc5d3`, job `164638590205`; also
  PASS at `e4a211b`, job `164632132520` (1 m 27 s):
  - `a configured server voice says the clinic voice is active and enables read-aloud` — PASS
  - `the server voice plays the answer audio, never falls back to browser speech, and ends cleanly` — PASS
  - `read-aloud stops at once when turned off and does not replay the answer later` — PASS
  - `a device with voices but no Persian voice is told so, and reads nothing in another voice` — PASS
- **Visual shots:** PASS at `e4a211b`, job `164632132383` (2 m 6 s).
- **Full E2E suite:** at `2dd5a1f` job `164615857973` failed on two 404-stub issues from
  `/tts/status` in `consult.spec.ts` / origin-only chat test plus the new voice test reading the
  English welcome first; all three were fixed (`200ec18`, `e4a211b`) and the focused voice suite
  passed. Full E2E at `e4a211b` (job `164632132108`): 103 passed, 2 skipped, 1 failed
  (`one message at a time` — the hologram's 3 s «thinking» window elapsed on the loaded runner
  because every send created an AudioContext even when the server voice was not configured).
  Fixed in `01cc5d3` (prime only when the configured server voice is active); **full E2E PASS
  at `01cc5d3`**, job `164638590746` (10 m 23 s, 103 passed, 2 skipped), together with build
  PASS (`164638590410`), Voice QA PASS (`164638590205`), Pages deploy PASS (`164638790914`).
- **Worker deploy:** PASS at `2dd5a1f`, job `164615858103` (47 s); live `/health` reports
  `tts:true`, `/tts/status` reports `{"ok":true,"configured":true,"provider":"edge","voice":"fa-IR-DilaraNeural"}`.
  Later commits changed only frontend/tests/docs, so the deployed Worker code is unchanged.
- **GitHub Pages deploy:** PASS at `e4a211b`, job `164632383706` (11 s); live site
  `https://hrshahravi.github.io/Hamid-ravanplus/` serves the updated bundle.

### iPhone Safari — actual device browser (real, foreground)
Device/browser reported by the page: `iPhone OS 18_6`, `AppleWebKit/605.1.15`, `Version/26.0
Mobile/15E148 Safari/604.1` (the app's in-app Safari/WebKit browser on the user's iPhone).

| Check | Result | Measured evidence |
| --- | --- | --- |
| `/tts/status` and live server voice note | PASS | `configured:true, provider:"edge", voice:"fa-IR-DilaraNeural"`; picker shows «صدای فارسی سرور کلینیک فعال است» |
| Real MP3 download from Worker | PASS | HTTP 200 `audio/mpeg`; e.g. 24,480 / 26,928 / 31,680 bytes for Persian sentences |
| HTMLAudioElement playback | PASS | `played: resolved`, `currentTime 0.48 s`, `duration 4.49 s`, `readyState 4`, `error 0` |
| Web Audio decoded playback (new path) | PASS | `decodeAudioData` → 4.68 s, 24 kHz mono; analyser `avgRms 0.149`, `maxRms 0.164`; `source.stop()` immediate |
| Old MediaElementSource analyser | **FAIL found & replaced** | analyser `maxRms 0` while `currentTime` advanced on the same device |
| App hook: tap read-aloud → speaking | PASS | «در حال خواندن پاسخ» appeared 1.9 s after the tap (fetch + decode + start), still speaking at +1.2 s, no `ttsProblem` |
| App hook: tap to stop | PASS | state returned to «آماده — منتظر پیام شما» immediately after the off tap; no further playback |
| First-chunk latency | measured | tap→speaking 1.9 s including network; `/tts` fetch 1.15–1.43 s to headers + 0.19–0.25 s body on this session; prefetch removes inter-sentence fetch gap |
| CORS from live GitHub Pages origin | PASS | `GET /tts/status` 200; `POST /tts` 200 `audio/mpeg` readable as a Blob |
| TTS failure keeps text | PASS (code + tests) | `ttsProblem` only; answer stays written; server failure retries once then falls back or shows speech-only note |
| Stop and continuation | PASS | Off tap stops immediately and no further `/tts` request or replay happens (Chromium E2E + iPhone Safari); consecutive sentences continue after punctuation pauses; turning read-aloud on again restarts the current answer from its first sentence (there is no mid-sentence pause control in the UI) |

### Android Chrome — real device
- **NOT TESTED on a physical Android device in this environment.** No Android device is reachable
  from this session. Covered by the Chromium automation above (server playback, stop/no replay,
  voice notice) and the cross-browser Web Audio path; the same `AudioContext` + decoded buffer
  path is used in Chromium. A real Android Chrome listening/lip-sync check must still be done by
  the user before declaring the mission complete.

## 4. What could not be verified without a device / human listener

1. **Listening by ear:** exact warmth/naturalness, pronunciation of individual Persian words,
   names, numbers (the duration check supports number-word reading), and pause feel were not
   heard by the agent; they need the user to listen on iPhone Safari and Android Chrome.
2. **Visual lip movement:** the real-audio analyser RMS above proves real PCM drives the mouth
   source, and unit tests prove `poseToViseme` maps it; seeing the 3D lips move smoothly in a
   frame cannot be confirmed from text tools — needs the user's eye on the avatar while speaking.
3. **Android Chrome** and real cellular weak-network/throttled behavior (the retry/backoff and
   status reconnect are unit/code verified; radio conditions were not emulated on a phone).
4. **Battery/CPU/thermal profiling on a phone:** no battery API/physical instrument here. The
   implementation removes per-sentence AudioContext creation/close, reuses one context/element,
   caps prefetch at one chunk, revokes object URLs and updates visemes only on change; a device
   profiling run remains a manual step.
5. **Edge provider availability:** unofficial free endpoint with no SLA; typed failures fallback
   to the browser Persian voice or written answer.

## 5. Live addresses and commits

- Commit: `01cc5d3` — `perf(voice): prime mobile audio only when the server voice is active`
  (current production frontend/Worker after the QA mission); Worker production code at
  `73a3014`, Pages at `01cc5d3`.
- Live addresses: `https://hrshahravi.github.io/Hamid-ravanplus/` and
  `https://ravanplus-chat.hrshahravi.workers.dev`.
- Commits: `2dd5a1f` (hardening/prefetch/retry/normalization), `200ec18` (e2e status stubs +
  Voice QA workflow), `e077a5b` (Web Audio decoded playback + real iOS lip sync),
  `e4a211b` (localized welcome speech + server-voice e2e ordering), `73a3014` (language-aware
  Edge text sanitising for English digits), `01cc5d3` (prime mobile audio only when the server
  voice is active).
