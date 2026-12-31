# Noor Persian voice (TTS) report

Date: 2026-12-31
Repository: `Hamid-ravanplus`
Production Worker: `https://ravanplus-chat.hrshahravi.workers.dev`
Production site: `https://hrshahravi.github.io/Hamid-ravanplus/`

## 1. Audit and root cause of the warning

The warning
«این دستگاه صدای فارسی ندارد؛ خواندن با صدای پیش‌فرض مرورگر انجام می‌شود و ممکن است درست تلفظ نشود.»
came from the **browser voice layer**, not from Petros or the AI conversation:

1. `useSpeechVoice` reads `window.speechSynthesis.getVoices()` and sets `missingVoice` when the
   browser lists voices but none matches Persian (`voiceCount > 0 && voiceName === null`).
2. `missingVoiceNote()` printed that sentence, and the read-aloud button was disabled while it was
   true. The sentence also said "reading with the browser default voice happens", while `speak()`
   actually skipped speaking when no Persian voice matched and the button was disabled — the note
   and behaviour disagreed.
3. **Voice matching was too narrow (a real implementation defect):** Persian voices whose language
   tag used an underscore (`fa_IR`) or an ISO Persian code (`fas`, `per`, `pes`) were not
   recognised by `isPersianVoice` / `voicesFor` / `pickVoice`, because they only tested
   `^fa(\b|-|$)`. A device with such a voice was told it had no Persian voice.
4. The architecture only used installed browser voices. On a device with no Persian voice package
   (common on fresh iOS/Android installs), reading aloud was unavailable. No server-side voice
   existed in the Worker.
5. Speech failures (synthesis) shared one `problem` field with microphone errors, making it easy
   to confuse "no voice" / TTS failure with an AI failure in the UI.

It was **not** a Petros conversation error: the text answer always arrived and was stored; only
the read-aloud layer was affected. The audit also confirmed `SpeechSynthesis` exposes no PCM
audio stream to Web Audio in browsers, and Petros documents no STT/TTS endpoint (`/v1/models`
lists only `petros-auto`; `/v1/audio/voices` returns 404).

## 2. Implemented fixes

### Browser voice fixes (works without any server configuration)
- `isPersianVoice`, `voicesFor`, `pickVoice`, `rankVoicesFor` normalise language tags
  (`_` → `-`) and accept `fa`, `fa-IR`, `fa_IR`, `fas-*`, `per-*`, `pes-*` plus Persian/Farsi
  names, while still rejecting Bulgarian `Daria`.
- The warning text now matches actual behaviour and says the answer stays written, naming both
  remedies (install a Persian device voice or enable the clinic server voice). The read-aloud
  control is enabled when either a Persian browser voice **or** the server voice is available.
- A separate `ttsProblem` state was added for speech-generation and playback failures; microphone
  permission/recognition errors remain in `problem`. Missing Persian voice and TTS failures never
  mark the conversation answer as an AI failure.
- Microphone/device errors gained explicit mappings for `NotAllowedError`, `PermissionDeniedError`,
  `SecurityError`, `NotFoundError`, `DevicesNotFoundError`, `NotReadableError`, `TrackStartError`
  with Persian and English messages.
- The existing duplicate-transcript guard, interruption/cancel cleanup, sentence chunking
  (≤220 chars), punctuation pauses and opt-in auto-listen are preserved.

### Independent server-side Persian voice adapter (new)
- `server/tts.ts`: provider-independent TTS adapter implementing the common OpenAI-compatible
  `POST /audio/speech` contract:
  - request: `{ model, input, voice, response_format, language }`; optional Bearer key in the
    header only;
  - response: audio bytes (`audio/*` or `application/octet-stream`) **or** JSON with base64 audio
    (`audio_base64`/`audio`/`data`, optional `content_type`);
  - typed failures: `not-configured`, `timeout`, `provider-error`, `empty`, `cancelled`;
  - limits: max 600 characters per request, max 2 MB audio, 15 s timeout, abort support.
- Worker routes:
  - `GET /tts/status` → `{ ok: true, configured, provider }` (never exposes URL or key);
  - `POST /tts` → validates text/lang, rate-limits 30/min per IP, returns audio bytes with CORS and
    the audio content type, or a typed JSON failure (503 `not-configured`, 422 validation, 502/504
    provider/timeout);
  - `GET /health` now includes `tts: true|false` (no secret).
- Browser client `src/api/ttsClient.ts`: asks `/tts/status` once, posts each sentence to `/tts`,
  returns an audio `Blob` or typed failure, supports abort/timeout, and caches `not-configured` by
  switching the hook to the browser voice. When neither is available, text remains fully usable.
- `useSpeechVoice` now has two voice engines behind the same API:
  - **server voice (preferred when configured):** sentence-by-sentence fetch of real audio and
    playback through `HTMLAudioElement`; cancellation aborts the fetch, pauses/stops the audio,
    disposes the Web Audio analyser and revokes the object URL; natural pauses reuse the same
    punctuation timing; failures fall back to the browser Persian voice when present, otherwise
    show `ttsFailureNote` and stop (never triggers auto-listen on failure).
  - **browser voice:** the previous path with activity gating and chunking, kept as fallback.
  - `VoicePicker` shows that the clinic server voice is active when configured; otherwise it
    lists ranked browser voices as before.
- **Real-audio lip synchronization for the server voice:** while server audio plays, an
  `AudioMouthAnalyser` (Web Audio AnalyserNode on the actual audio element) samples amplitude and
  feeds `AudioMouthDriver`; `poseToViseme` maps the real loudness/brightness pose to the avatar's
  mouth shape (closes to `rest` in silence), and the loop stops immediately on cancel/error/end.
  If Web Audio is unavailable (`AudioContext` creation fails), playback falls back to a proportional
  timeline across the real audio duration. Browser SpeechSynthesis remains on the boundary/activity
  path because it exposes no PCM.

## 3. Selected TTS architecture and external dependency

```
Browser (chat / consultation)
  ├─ text/voice → Cloudflare Worker /chat → Petros petros-auto (unchanged)
  └─ voice out  → Worker /tts (adapter) → configured OpenAI-compatible TTS provider
                   └─ if not configured / fails → browser Persian SpeechSynthesis → written text
```

- **No paid service was purchased and no credential was added.** The provider is intentionally
  pluggable so any authorised service or a self-hosted engine can be connected without code
  changes.
- **Exact external dependency to enable the independent server voice:** deploy or obtain an
  OpenAI-compatible TTS HTTP endpoint with a Persian female voice and set Cloudflare Worker
  secrets/variables (never in the frontend):
  - `TTS_PROVIDER_URL` (required to enable; https base URL, e.g. `https://tts.example/v1`)
  - `TTS_PROVIDER_PATH` (optional, default `/audio/speech`)
  - `TTS_MODEL` (optional, default `tts-1`)
  - `TTS_VOICE_FA` (required by your chosen provider; default placeholder `fa-IR`)
  - `TTS_VOICE_EN` (optional; defaults to `TTS_VOICE_FA`)
  - `TTS_API_KEY` (optional Worker Secret if the provider needs one)
  - `TTS_RESPONSE_FORMAT` (optional, default `mp3`)
  Suitable provider categories (operator chooses and authorises; none configured or tested live in
  this repository): a hosted Persian TTS API exposing an OpenAI-compatible audio endpoint, or a
  self-hosted open-source engine (e.g. Piper/VITS Persian weights wrapped by a small HTTP
  adapter). No service is claimed as configured until `GET /tts/status` reports
  `configured:true` and real audio is heard on a device.

## 4. Error states (kept separate)

| State | Where | User-visible behaviour |
| --- | --- | --- |
| AI response generation failure | chat error bubble / `kind:"unavailable"` | "The model could not be reached…" with retry; independent of voice |
| TTS generation failure | `ttsProblem` (server provider error/timeout/empty or browser synthesis error) | Persian speech-only notice: "صدای فارسی سرور در این لحظه در دسترس نیست؛ پاسخ نوشته می‌شود…" plus browser fallback when possible |
| Missing Persian browser voice | `missingVoice` (only when no server voice) | Accurate note: answer stays written; install a Persian voice or enable server voice; read-aloud disabled until one exists |
| Microphone permission/device failure | `problem` | Clear Persian/English permission, not-found or device-busy message |
| Audio playback failure / blocked autoplay | `ttsProblem` playback note | Answer stays on screen; browser fallback tried when available; auto-listen not started on failure |

## 5. Testing

Automated tests added:
- `server/tts.test.ts`: config parsing/validation, no provider/URL/key leak in status, request
  shape, audio bytes and JSON base64 replies, provider errors, network failure, timeout and
  cancellation.
- `worker/tts.test.ts`: 503 `not-configured` without provider, health `tts` flag, configured
  status, provider request shape/Bearer header, audio response with CORS/content type, 422
  validation, 502 provider error.
- `src/api/ttsClient.test.ts`: same-origin URL derivation, status lookup, audio blob success,
  not-configured/failed/empty/offline/cancelled outcomes.
- `src/voice/persianVoice.test.ts`: underscore and ISO Persian tags recognised; missing voice /
  server TTS notices are speech-only and never mention model/AI failure.
- `src/voice/audioLipSync.test.ts`: real-audio pose-to-viseme mapping, silence to `rest`.
- Existing suites (Persian chunking/pauses/ranking, voice-text Worker prompt consistency, rooms,
  clinical, persistence, booking) remain in the build.

Test results are recorded on the latest commit's `build` job (see §7 after CI). Real-device tests
(iPhone Safari, Android Chrome, desktop Chromium microphone/speaker, real provider audio) remain a
manual step — see §6.

## 6. Remaining limitations and dependencies

1. **No TTS provider is configured in production yet.** The adapter is implemented and tested with
   mock providers; live `/tts/status` currently reports `configured:false`, so production keeps
   the browser voice/text fallback until the operator sets the environment variables above.
2. **Real-device validation is not possible from this environment.** Browser voice recognition,
   synthesis permission prompts, server audio autoplay policy (iOS may require a tap) and
   pronunciation on Android Chrome, iPhone Safari and desktop Chromium must be verified on real
   devices. Automated tests and mock providers are clearly distinguished from that.
3. **Browser `SpeechSynthesis` lip sync** remains boundary/activity-driven (no PCM stream);
   server-voice audio uses real Web Audio amplitude via `AudioMouthAnalyser`.
4. **Provider-specific voice names:** `TTS_VOICE_FA` must be set to a valid Persian female voice
   name for the chosen provider; the default placeholder is not a guarantee of voice quality.
5. No change was made to Petros (`petros-auto`), D1 schema, rooms, identity, or existing
   conversations; text conversation stays functional if TTS is missing or failing.

## 7. Deployment and verification

- Commit: `a1dc18f` — `feat(voice): add provider-independent server Persian TTS adapter with real-audio lip sync and clearer voice states`.
- CI on `a1dc18f`: `build` (tsc + full unit suite + Vite build) **PASS**, job `164032316485`
  (30 s); Cloudflare Worker deploy **PASS**, job `164032315866` (49 s); GitHub Pages deploy
  **PASS**, job `164032607039` (9 s). Playwright E2E and visual shots were still running when
  this report was written; the existing no-Persian-voice E2E expectation (warning shown,
  read-aloud disabled when no server voice) is preserved by design.
- Live verification after the `a1dc18f` Worker deploy:
  - `GET /health` → HTTP 200 with `ok:true, ai:true, gateway:true, provider:"petros",
    model:"petros-auto", rooms:8, db:true, tts:false`.
  - `GET /tts/status` → HTTP 200 `{"ok":true,"configured":false,"provider":null}`.
  - `POST /tts` with `{"text":"سلام","lang":"fa"}` → HTTP 503
    `{"ok":false,"kind":"not-configured","problem":"The server Persian voice is not configured on this deployment."}`
  - `POST /chat` identity still HTTP 200 `kind:"identity"` — text conversation unaffected.
- This confirms the external provider is the only remaining dependency for the independent
  server voice; until configured, the fixed browser voice detection, accurate warning, Persian
  error separation and text fallback are live.
