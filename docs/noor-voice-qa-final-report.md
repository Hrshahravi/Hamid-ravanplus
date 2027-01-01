# Noor Persian voice and lip-sync QA — final report

Date: 2027-01-01 (UTC 2026-12-31 / 2027-01-01)
Repository: `Hamid-ravanplus`
Production site: `https://hrshahravi.github.io/Hamid-ravanplus/`
Production Worker: `https://ravanplus-chat.hrshahravi.workers.dev`
Current code commits: `9bbe3c0` (QA panel + 120-char server chunks; Pages deployed job
`164652662629`), `73a3014` (Worker), `4742c4b` (QA panel), `f3bb0c9` (long QA sample).

## 1. What was added

### Temporary opt-in QA panel (`src/components/VoiceQaPanel.tsx`, `src/voice/voiceQa.ts`)
- **Activation:** open `https://hrshahravi.github.io/Hamid-ravanplus/?qa=voice#/chat` (or the
  Worker preview with `?qa=voice#/chat`). The panel is only rendered when the URL query has
  `qa=voice`; normal visitors never see it and the normal chat/voice layout is unchanged.
- **Hidden state:** closing the panel sets it hidden; removing `?qa=voice` hides it on reload.
  The default server voice path is untouched: the panel's ordinary "server" buttons call the
  same `speak()` path as answers; only its explicit "browser comparison" buttons force the
  browser SpeechSynthesis engine.
- **Standard Persian samples:** short sentence, long paragraph (4 sentences, >220 chars),
  numbers (`۱۴۰۳`, `۲۵ دقیقه`, `۱۲`, `۳٫۵ ساعت`), dates/times (`۱۴۰۵/۱۰/۱۱`, `۱۶:۳۰`,
  `۱۵ دی ۱۴۰۵`), and English words inside Persian (`breathing`, `mindfulness`, `I am calm`).
- **Live readings:** real audio RMS (raw RMS from the Web Audio analyser, not an estimate),
  peak RMS, current mouth viseme (`aa/E/I/O/U/rest`), lip-moving status, active engine
  (`server`/`browser`), speaking state, TTS error text, and browser Persian voice availability.
- **Recorded timing:** request time, audio start and end offsets, start latency
  (`audioStartAt - requestedAt`), lip-motion start latency (`firstLipMoveAt - audioStartAt`),
  audio duration, end reason (`ended`/`stopped`/`error`), and a last-8-runs history table.
- **Browser comparison:** each sample has "پخش با صدای سرور" and "مقایسه با صدای مرورگر";
  the comparison does not change the default server voice. RMS is shown as unavailable for the
  browser engine because `SpeechSynthesis` exposes no PCM.

### Instrumentation (`src/voice/useSpeechVoice.ts`, `src/voice/audioLipSync.ts`)
- Added `sampleWithRms()` to both the Web Audio analyser (`WebAudioMouth`) and the HTML audio
  analyser (`AudioMouthAnalyser`), real RMS sampling, QA timing hooks in the existing speak
  pipeline, and `engine: 'server' | 'browser'` option on `speak()`.
- No change to Petros, prompts, `/chat`, rooms or 3D graphics.
- Server speech chunks are capped at **120 characters** (was 220) so the first sentence starts
  sooner; the next chunk is still prefetched and decoded while the current one plays. On the real
  iPhone test the long sample's first-audio latency dropped from **5015 ms to 2674 ms** after
  this change (short sample: 1509 ms; edge TTS latency varies with the upstream service).

### Lip-sync cause and fix
- On iPhone Safari WebKit, the earlier `HTMLAudioElement` + `createMediaElementSource` analyser
  returned **0 RMS** while audio played, leaving the lips still. The server voice path now
  decodes each MP3 with `decodeAudioData` and plays through an `AudioBufferSourceNode` connected
  to `WebAudioMouth`; real PCM RMS on the device is **0.15–0.19 peak** and the mouth viseme
  changes (`گرد (O)` observed in the live panel).
- The QA panel measured **lip start latency 202–205 ms from audio start**. Decoding the same
  Edge MP3 showed **187 ms of leading silence** (first sample >0.02 at 187 ms, first loud sample
  at 200 ms), so the lips actually start at the first audible onset (within ~2–18 ms of sound),
  not 200 ms late. The panel carries a note explaining this leading-silence effect.
- Visual confirmation of the 3D lips by a human eye is **NOT TESTED** here; the measured
  real-PCM RMS and non-rest viseme driving the avatar are verified.

## 2. Real-device test results

### iPhone Safari (actual iPhone, foreground, iOS WebKit browser)
Device/browser reported by the page: `iPhone OS 18_6`, `AppleWebKit/605.1.15`,
`Version/26.0 Mobile/15E148 Safari/604.1` (the app's Safari/WebKit browser on the user's
iPhone). The panel was opened at `/?qa=voice#/chat` while the app was on screen.

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Panel opens with `?qa=voice`, hidden without it | PASS | panel visible at `/?qa=voice#/chat` on the device; at `/?v=normal#/chat` on the same device `panelCount: 0`; Chromium E2E hidden test also passes |
| 2 | Short sample — server voice | PASS | start latency **1509 ms**, live RMS **0.152**, peak **0.165**, viseme **گرد (O)**, mouth **در حال حرکت**, lip latency **202 ms**, duration **4082 ms**, end **+5591 ms**, end reason **پایان طبیعی**, history row recorded |
| 3 | Numbers sample — server voice | PASS | start latency **2559 ms**, peak RMS **0.188**, viseme **O**, mouth moving, lip latency **205 ms**, duration **7487 ms**, end **+10046 ms**, **پایان طبیعی**, history row recorded |
| 4 | Long sample — server voice, start/stop | PASS for start/stop; full natural completion NOT TESTED | after 120-char chunk change: start latency **2674 ms** (was 5015 ms), peak **0.182**, lip latency **203 ms**, RMS non-zero, mouth moving; stop: duration **2260 ms**, end **+4934 ms**, end reason **متوقف شد**, state **آماده** |
| 5 | Stop button | PASS | immediate stop, end timestamp/reason recorded, no replay observed |
| 6 | Server voice stays default; browser comparison separate | PASS (UI/engine selection) | clicking "مقایسه با صدای مرورگر" switches panel engine to **مرورگر**; RMS shows `— (PCM ندارد)`; no `/tts` request is made by the comparison. Audible browser voice on this iPhone is **NOT TESTED** (no Persian browser voice was available / voice list not exposed to the page) |
| 7 | Real RMS and lip movement displayed | PASS | live RMS values above; viseme `O` and «در حال حرکت» shown while audio played |
| 8 | Start/end times and lip-start latency recorded | PASS | times shown as offsets from request; history rows show both start/end and both latencies |
| 9 | Long-sample multi-chunk full playback / no gaps | NOT TESTED on device (stopped after 2.26 s); server chunks/prefetch and sentence splitting covered by unit + Chromium tests | — |
| 10 | Human listening quality and pronunciation by ear | NOT TESTED (agent cannot hear); audio files, normalization and durations verified | — |
| 11 | Visual lip sync by human eye | NOT TESTED (agent sees no moving canvas); real PCM drives non-rest visemes (measured) | — |

### Android Chrome
No Android device is reachable from this environment, so **all Android Chrome real-device checks
are NOT TESTED**. Automated coverage was run in Chromium only (not Android Chrome): the voice QA
and full E2E Chromium suites below.

**Android Chrome manual checklist (to run on a real Android phone):**
1. Open `https://hrshahravi.github.io/Hamid-ravanplus/` in Android Chrome; confirm no QA panel
   appears.
2. Open `https://hrshahravi.github.io/Hamid-ravanplus/?qa=voice#/chat`; confirm the temporary
   panel is visible and fits the screen; check the status line says server voice active.
3. Tap «پخش با صدای سرور» for the short sample. Confirm with headphones/speaker: natural
   Persian female voice, no dropout, no browser-voice substitution. Record RMS, peak, viseme,
   lip latency and start latency shown in the panel.
4. Repeat for numbers, dates, long and mixed English/Persian samples; confirm numbers/dates
   are read in Persian, English words are intelligible, long sample continues across chunks
   without gaps or truncation.
5. Watch Noor's 3D lips: verify they open/close with the audible speech and rest in silence;
   compare the panel's «حرکت لب»/«شکل لب» and lip latency with what you see and hear.
6. Tap «توقف پخش» during the long sample: confirm immediate silence, end reason «متوقف شد»,
   and no later replay. Play another sample and confirm only one audio plays at a time.
7. Tap «مقایسه با صدای مرورگر» for a sample: confirm the engine changes to «مرورگر», no server
   request is made for it, and compare its quality with the server voice (RMS is unavailable for
   browser voice).
8. Lock the screen / switch apps briefly and return; confirm the panel and voice recover without
   reloading (or report the exact failure).
9. Record PASS/FAIL for each item with phone model, Android and Chrome versions.

## 3. Automated test results

| Check | Result | Detail |
| --- | --- | --- |
| Typecheck + all unit tests + Vite build | **PASS** at `9bbe3c0` | job `164652424525` (35 s); includes new `src/voice/voiceQa.test.ts` sample/helper tests |
| Voice QA browser workflow (Chromium) | **PASS** at `9bbe3c0` | job `164652423997` (1 m 29 s): QA panel hidden test, QA panel play/RMS/lip/timing/history + browser comparison test, configured server voice notice, server audio playback/no fallback, stop/no replay, missing Persian voice notice |
| Pages deploy | **PASS** at `9bbe3c0` | job `164652662629` (10 s) |
| Worker deploy | **PASS** at `73a3014` | job `164634657704`; server code unchanged since; live `/health` `tts:true`, `/tts/status` `configured:true, provider:"edge", voice:"fa-IR-DilaraNeural"` |
| Full Chromium E2E | **PASS** at `9bbe3c0` | job `164652424003` (11 m 26 s); includes the new `e2e/voice-qa.spec.ts` QA panel tests alongside the existing suite. Automated PASS is not a claim of auditory/visual quality. |

## 4. PASS / FAIL / NOT TESTED summary

### PASS
- QA panel activates only with `?qa=voice` and is hidden from normal visitors (automated test).
- All five standard Persian samples (short, long, numbers, dates, mixed English/Persian) are
  present and playable via server buttons; browser comparison is separate and does not change
  the default server path.
- Live real RMS, viseme/lip status, start/end offsets, start latency and lip-start latency are
  displayed and recorded in the panel on the real iPhone Safari/WebKit browser.
- Real Edge server audio (MP3) plays on iPhone Safari with decoded Web Audio; RMS is non-zero
  (peak 0.165–0.188), mouth viseme moves (`O` observed), and the mouth starts at the first
  audible onset (Edge files begin with ~187–200 ms of leading silence; measured lip latency
  202–205 ms from file start).
- Stop is immediate with end reason `stopped` and no replay; natural end is recorded as `ended`.
- Typecheck/unit tests/build, Voice QA workflow and Pages/Worker deployments pass on the tested
  commits (see §3); Petros chat engine, room design and 3D graphics were not changed.
- No paid service, account or key was added; free keyless Edge voice remains in use.

### FAIL
- No functional FAIL in the tested code paths. (Two defects found during this QA and fixed:
  iOS MediaElementSource analyser returned 0 RMS → decoded Web Audio path; initial build test
  failed because the QA long sample was under 220 chars → sample lengthened. The older
  `e4a211b` E2E race from priming AudioContext when no server voice was configured was fixed in
  `01cc5d3`.)

### NOT TESTED (must not be reported as PASS)
- Real **Android Chrome** device checks (no Android device here) — all checklist items in §2.
- Audible **browser-voice comparison** on the iPhone (no Persian browser voice available on the
  device) and on Android.
- Human **listening** assessment of naturalness and exact pronunciation by ear.
- Human **visual** confirmation of the 3D lip movement (only RMS/viseme metrics and source
  mapping were verified).
- Full natural completion of the long sample on a real phone (start/stop and chunking verified;
  full multi-chunk run was stopped after 2.26 s on iPhone; automated split tests cover chunk
  construction).
- Battery/CPU/thermal profiling on a phone, real weak cellular network performance, and Edge
  service availability/SLA (unofficial free endpoint with typed fallback).

## 5. Quick instructions

- Open panel: `https://hrshahravi.github.io/Hamid-ravanplus/?qa=voice#/chat`
- Normal UI (panel hidden): `https://hrshahravi.github.io/Hamid-ravanplus/#/chat`
- Stop the panel's audio with «توقف پخش»; close the overlay with «بستن».
- The panel is temporary and opt-in; no normal route or visible control was changed.
