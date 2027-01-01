# Noor Persian voice (TTS) report

Date: 2026-12-31
Repository: `Hamid-ravanplus`
Production Worker: `https://ravanplus-chat.hrshahravi.workers.dev`
Production site: `https://hrshahravi.github.io/Hamid-ravanplus/`

> QA, optimization, iPhone Safari playback/lip-sync findings and the Web Audio decoded playback
> change are recorded in `docs/noor-persian-tts-qa-report.md`.

## 1. Audit: root cause of the warning and the Petros TTS answer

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
the read-aloud layer was affected. `SpeechSynthesis` also exposes no PCM audio stream to Web Audio
in browsers.

### Does Petros have TTS?

**No.** The Petros repository (`https://github.com/pedrammokarrami/petros-ai-api.git`) was
downloaded and audited (`main.py`, `providers.py`, `config.py`, `API.md`):

- Petros exposes only chat/completion endpoints: `/v1/chat/completions`, `/v1/messages`,
  `/v1/messages/count_tokens`, `/v1/models`, `/health`, and admin/key routes. There is no
  `/audio/speech`, `/tts`, or voice-output endpoint.
- `API.md` accepts `input_audio` only as an **input** content part to chat models
  (`main.py:257-262`: base64 audio plus format). No audio output or voice selection is documented.
- `/v1/models` lists only `petros-auto`. There is no Petros TTS model or voice.
- Therefore no Petros model/voice is used for TTS, and **no Petros credit or extra cost** is
  incurred by speech.

## 2. Implemented fixes

### Browser voice fixes (works without any server configuration)
- `isPersianVoice`, `voicesFor`, `pickVoice`, `rankVoicesFor` normalise language tags
  (`_` → `-`) and accept `fa`, `fa-IR`, `fa_IR`, `fas-*`, `per-*`, `pes-*` plus Persian/Farsi
  names, while still rejecting Bulgarian `Daria`.
- The warning text now matches actual behaviour and says the answer stays written, naming both
  remedies (install a Persian device voice or use the clinic server voice). The read-aloud
  control is enabled when either a Persian browser voice **or** the server voice is available.
- A separate `ttsProblem` state was added for speech-generation and playback failures; microphone
  permission/recognition errors remain in `problem`. Missing Persian voice and TTS failures never
  mark the conversation answer as an AI failure.
- Microphone/device errors gained explicit mappings for `NotAllowedError`, `PermissionDeniedError`,
  `SecurityError`, `NotFoundError`, `DevicesNotFoundError`, `NotReadableError`, `TrackStartError`
  with Persian and English messages.
- The existing duplicate-transcript guard, interruption/cancel cleanup, sentence chunking
  (≤220 chars), punctuation pauses and opt-in auto-listen are preserved.

### Server-side Persian voice adapter (provider-independent)
- `server/tts.ts`: TTS adapter with two providers selected by Worker variables:
  - **`edge`** (activated in production, see §3): the keyless Microsoft Edge read-aloud neural
    voice through `server/edgeTts.ts`;
  - **`openai-compatible`**: any TTS service speaking the common OpenAI `POST /audio/speech`
    contract (`{ model, input, voice, response_format, language }`, optional Bearer key in the
    header only; audio bytes or JSON base64 audio). This is the path a future Petros TTS endpoint
    would use without code changes.
  - typed failures: `not-configured`, `timeout`, `provider-error`, `empty`, `cancelled`;
  - limits: max 600 characters per request, max 2 MB audio, 15 s timeout, abort support.
- Worker routes:
  - `GET /tts/status` → `{ ok: true, configured, provider, voice }` (never exposes URL or key);
  - `POST /tts` → validates text/lang, rate-limits 30/min per IP, returns audio bytes with CORS and
    the audio content type, or a typed JSON failure (503 `not-configured`, 422 validation, 502/504
    provider/timeout);
  - `GET /health` now includes `tts: true|false` (no secret).
- Browser client `src/api/ttsClient.ts`: asks `/tts/status` once, posts each sentence to `/tts`,
  returns an audio `Blob` or typed failure, supports abort/timeout, and caches `not-configured` by
  switching the hook to the browser voice. When neither is available, text remains fully usable.
- `useSpeechVoice` has two voice engines behind the same API:
  - **server voice (preferred when configured):** sentence-by-sentence fetch of real audio and
    playback through `HTMLAudioElement`; cancellation aborts the fetch, pauses/stops the audio,
    disposes the Web Audio analyser and revokes the object URL; natural pauses reuse the same
    punctuation timing; failures fall back to the browser Persian voice when present, otherwise
    show `ttsFailureNote` and stop (never triggers auto-listen on failure, never touches the AI
    answer).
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

## 3. Activated voice provider, cost and settings

```
Browser (chat / consultation)
  ├─ text/voice → Cloudflare Worker /chat → Petros petros-auto (unchanged)
  └─ voice out  → Worker /tts (adapter) → Microsoft Edge read-aloud neural voice (keyless, free)
                   └─ if it fails → browser Persian SpeechSynthesis → written text
```

- **Provider activated:** Microsoft Edge read-aloud neural TTS (the same service Edge's
  "Read aloud" uses), protocol ported for Cloudflare Workers in `server/edgeTts.ts` (Sec-MS-GEC v2
  token, speech config, SSML request, MP3 frames until `turn.end`; ported from the edge-tts 7.4
  protocol, no new dependency added).
- **Persian voice:** `fa-IR-DilaraNeural` — Persian (Iran), **Female**, Status GA,
  personalities Friendly/Positive, natural neural voice with correct Persian pronunciation and
  punctuation pauses. Confirmed in the live Edge voice list at deployment time.
- **English voice:** `en-US-AriaNeural` (fallback for English UI text).
- **Cost / credits:** **0**. No API key, account, subscription or credit card is required, no new
  paid provider was added, and **no Petros credit** is spent on speech.
- **Settings required (already committed in `wrangler.toml` `[vars]`, not secrets):**
  - `TTS_PROVIDER = "edge"` (enables the keyless provider)
  - `TTS_VOICE_FA = "fa-IR-DilaraNeural"`
  - `TTS_VOICE_EN = "en-US-AriaNeural"`
  - No Worker secret is needed for this provider (`TTS_API_KEY` is used only by the
    `openai-compatible` provider).
- **Switching to Petros or another OpenAI-compatible TTS later (no code change):** set
  `TTS_PROVIDER = "openai-compatible"`, `TTS_PROVIDER_URL = "https://aipetros.xyz/v1"`,
  `TTS_PROVIDER_PATH = "/audio/speech"` (default), `TTS_MODEL`, `TTS_VOICE_FA`, optionally
  `TTS_VOICE_EN`, and `TTS_API_KEY` as a Worker Secret if the endpoint requires one.
  `GET /tts/status` reports the real state from these settings.
- **Natural pauses and long conversations:** answers are split into short spoken chunks
  (`splitForSpeech`, ≤220 chars) with punctuation pauses (80/95/115/130/190 ms), so long
  conversations read naturally and playback starts without waiting for the whole answer. Each
  chunk is a short request (bounded by 600 chars) to keep latency low and allow instant
  stop/interruption. The lip-sync mouth follows the real audio amplitude, not a timer.

## 4. Error states (kept separate)

| State | Where | User-visible behaviour |
| --- | --- | --- |
| AI response generation failure | chat error bubble / `kind:"unavailable"` | "The model could not be reached…" with retry; independent of voice |
| TTS generation failure | `ttsProblem` (server provider error/timeout/empty or browser synthesis error) | Persian speech-only notice: "صدای فارسی سرور در این لحظه در دسترس نیست؛ پاسخ نوشته می‌شود…" plus browser fallback when possible |
| Missing Persian browser voice | `missingVoice` (only when no server voice) | Accurate note: answer stays written; install a Persian voice or server voice is used; read-aloud disabled only when neither exists |
| Microphone permission/device failure | `problem` | Clear Persian/English permission, not-found or device-busy message |
| Audio playback failure / blocked autoplay | `ttsProblem` playback note | Answer stays on screen; browser fallback tried when available; auto-listen not started on failure |

TTS failures never alter or block the text/AI response path.

## 5. Testing

Automated tests added/updated:
- `server/edgeTts.test.ts`: Sec-MS-GEC v2 token format and five-minute window determinism; Edge
  URL/headers/SSML escaping/XML sanitising; binary MP3 frame reassembly until `turn.end`; typed
  failures for no audio, early close, unreachable service, HTTP 403 refusal, cancellation and
  timeout.
- `server/tts.test.ts`: config parsing/validation, no provider/URL/key leak in status
  (`voice` included), request shape, audio bytes and JSON base64 replies, provider errors, network
  failure, timeout and cancellation; edge provider configuration without URL/key and a full
  websocket adapter round-trip.
- `worker/tts.test.ts`: 503 `not-configured` without provider, health `tts` flag, configured
  status (including edge `configured:true, provider:"edge", voice:"fa-IR-DilaraNeural"`), provider
  request shape/Bearer header, audio response with CORS/content type, 422 validation, 502 provider
  error.
- `src/api/ttsClient.test.ts`: same-origin URL derivation, status lookup, audio blob success,
  not-configured/failed/empty/offline/cancelled outcomes.
- `src/voice/persianVoice.test.ts`: underscore and ISO Persian tags recognised; missing voice /
  server TTS notices are speech-only and never mention model/AI failure.
- `src/voice/audioLipSync.test.ts`: real-audio pose-to-viseme mapping, silence to `rest`.
- `e2e/chat.spec.ts`: new E2E test for the active server voice state — `/tts/status` configured
  answers the voice picker note «صدای فارسی سرور کلینیک فعال است» and enables read-aloud even with
  no browser voices.
- Existing suites remain in the build.

Results:
- `a43f98d`: typecheck passed; 2 unit assertions failed on frame ordering in the new Edge adapter
  (a binary frame and `turn.end` arriving in the same tick were processed out of order). Fixed by
  serialising message handling in `server/edgeTts.ts`.
- `a9c2d1d`: **build (typecheck + all 390 unit tests + Vite build) PASS**, job `164245989612`
  (29 s); **Worker deploy PASS**, job `164245990077` (45 s); **GitHub Pages deploy PASS**, job
  `164246199367` (8 s). Playwright E2E job `164245989548` was still running when this report was
  written; the no-Persian-voice E2E test stubs the Worker origin, so it keeps its own
  `configured:false` expectation.
- `721aac1` (docs): build PASS, Pages deploy PASS (`164248059182`, 14 s); E2E and visual shots were
  still running.
- `640830c` (new E2E test): build and E2E were running when this report was written.

Live verification against the deployed production Worker (`/tts` checked from the Worker's own
origin):
- `GET /health` → HTTP 200, `ok:true, ai:true, gateway:true, provider:"petros",
  model:"petros-auto", rooms:8, db:true, tts:true`.
- `GET /tts/status` → HTTP 200
  `{"ok":true,"configured":true,"provider":"edge","voice":"fa-IR-DilaraNeural"}`.
- `POST /tts` `{"text":"سلام، من نور هستم. حالت چطور است؟","lang":"fa"}` → HTTP 200,
  `content-type: audio/mpeg`, **24,480 bytes** of real MP3 audio (frame header `ff f3 64 c4`).
- `POST /tts` `{"text":"سلام. من نور هستم؛ کنار شما می‌مانم. امروز حالتان چطور است؟","lang":"fa"}`
  → HTTP 200, `audio/mpeg`, **39,744 bytes** (real audio length grows with the sentence and
  punctuation pauses).
- `POST /tts` English text → HTTP 200, `audio/mpeg`, 13,680 bytes.
- `POST /chat` identity question → HTTP 200 `kind:"identity"` from Noor; text conversation is
  unaffected by TTS.
- **Live site UI check** (`https://hrshahravi.github.io/Hamid-ravanplus/#/chat`): the chat page
  fetched `/tts/status` from the production Worker, rendered
  `voice-picker-server` with «صدای فارسی سرور کلینیک فعال است / پاسخ‌ها با صدای فارسیِ سرور خوانده
  می‌شوند و به صدای نصب‌شده روی این دستگاه وابسته نیستند.» and left the read-aloud control
  enabled. The browser voice fallback note is no longer shown while the server voice is active.
- **CORS from the live site origin verified:** from `https://hrshahravi.github.io`, `GET /tts/status`
  returned 200 `configured:true, provider:"edge", voice:"fa-IR-DilaraNeural"` and `POST /tts` with
  Persian text returned 200 `audio/mpeg` (`Blob` 13,104 bytes) — the browser is allowed to read
  the audio for the active provider.

Not verified here (needs the user's devices):
- **iPhone Safari and Android Chrome playback**: autoplay policy (iOS may require the first
  read-aloud tap), actual audible output, pronunciation/pauses by ear, and lip-sync on screen must
  be confirmed on real devices. No physical device is reachable from this environment.
- The synthetic MP3 bytes, file size, content type and status are verified server-side; listening
  quality and device playback are not.

## 6. Remaining limitations and dependencies

1. **The provider is unofficial and has no SLA.** Microsoft's Edge read-aloud endpoint is free and
   keyless but not a documented public API; its token (Sec-MS-GEC v2, Edge version
   `143.0.3650.75`) may change. If it fails, `/tts` returns a typed failure, the app reports a
   speech-only notice and falls back to the browser Persian voice or plain written answers; the
   AI/text path is never affected. An official OpenAI-compatible endpoint (or a future Petros TTS)
   can replace it through Worker variables only.
2. **Real-device validation is not possible from this environment.** Browser voice recognition,
   synthesis permission prompts, server audio autoplay policy and pronunciation on iPhone Safari,
   Android Chrome and desktop Chromium must be verified on real devices. Automated tests and server
   checks are clearly distinguished from that.
3. **Browser `SpeechSynthesis` lip sync** remains boundary/activity-driven (no PCM stream);
   server-voice audio uses real Web Audio amplitude via `AudioMouthAnalyser`.
4. No change was made to Petros (`petros-auto`), D1 schema, rooms, identity, or existing
   conversations. This mission's real-voice acceptance remains **not complete** until the real
   Persian female voice is heard and confirmed on the user's devices (iPhone Safari / Android
   Chrome).
5. Deferred missions (ready-made realistic avatar, ready-made clinic interiors, full
   authentication and persistent psychological records) are untouched.

## 7. Deployment and verification summary

- Commits: `a43f98d` — `feat(voice): activate keyless Persian female Edge neural voice in the
  Worker`; `a9c2d1d` — `fix(voice): process Edge speech frames in order before turn.end settles`;
  `721aac1` — `docs(voice): record Petros TTS audit, activated Persian voice and live
  verification`; `640830c` — `test(voice): cover the active server voice state on the chat page`.
- `a9c2d1d` CI: build PASS (`164245989612`), Worker deploy PASS (`164245990077`), Pages deploy
  PASS (`164246199367`); `721aac1` build PASS and Pages deploy PASS (`164248059182`). E2E and
  visual shots were still running at report time.
- Worker config now reports the real TTS state in `/tts/status` (`configured:true`,
  `provider:"edge"`, `voice:"fa-IR-DilaraNeural"`) and `/health` (`tts:true`).
- Previous unconfigured state (`configured:false`, `POST /tts` 503) is documented above as the
  pre-activation baseline; it was replaced by this deployment.
