# RavanPlus — Production Acceptance Audit

- Repository: `Hrshahravi/Hamid-ravanplus`, branch `personal/main`
- Audited implementation: `e3ebb32` … fixed through `189d6d9` (starting point `b24d395`)
- Live site: https://hrshahravi.github.io/Hamid-ravanplus/
- Live Worker: https://ravanplus-chat.hrshahravi.workers.dev (`/chat`, `/health`)
- Real device used: iPhone, iOS 18.6, Safari 26.0 (FreeMilk in-app browser), 393×852
- Automated browser: GitHub Actions Ubuntu runner, Playwright Chromium (headless, software WebGL), 390×844, 1440×900
- Audit date: 2026-12-15

Labels used throughout: **PASS**, **FAIL**, **NOT TESTED**, **BLOCKED**.

---

## 1. Live visual inspection

### 1.1 The eight therapy rooms (rendered by the visual-review workflow)

Pictures published on the `visual-review` branch, rendered from this build and downloaded to
`/scratchpad/audit/`:

| Room | Picture | What the picture shows | Verdict |
|---|---|---|---|
| Corridor & lobby | `00-corridor-lobby.png` | Oak floor with brass lines, walnut slat ceiling, hanging Persian room signs, planters, lit doors | PASS |
| Child & adolescent | `room-child-adolescent.png`, `close-child-adolescent.png` | Play rug with rings, low table, child stools, armchairs, desk with monitor, shelves, person seated, plants | PASS (sparse in places) |
| Clinical assessment | `room-clinical-psychology.png` | Desk, monitor, task lamp, one seated person, rug, stone wall, window | PASS (noticeably empty) |
| Individual therapy | `room-individual-therapy.png`, `desktop-individual-therapy.png` | Desk with monitor, two chairs, three people, lamp, side table, slat wall | PASS (empty corners) |
| Couples & family | `room-couples-family.png` | Sofa, two armchairs, coffee table, lamp, two seated people | PASS |
| Meditation & calming | `room-sex-therapy.png` | Two mats, cushions, low stone table with bowl, pendant, seated person, stone wall | PASS |
| Group therapy | `room-anxiety-stress.png` | Eight chairs in a circle with seated people, ceiling light ring, slat wall | PASS |
| Trauma & grief | `room-trauma-grief.png` | Two armchairs, coffee table, reading shelves, two people; one seated person's back fills part of the lower-left foreground | PASS with cosmetic note |
| Addiction | `room-addiction.png` | Two armchairs facing, round table, slat and stone walls, two people | PASS with cosmetic note |

Cosmetic observations, not defects: several rooms read sparse; the room title pill truncates
“Addiction & compulsive behaviour ther…”; the forward camera in trauma-grief is partly blocked
by a seated person.

### 1.2 The dedicated chat page (live site, real iPhone)

- `#/chat` opened from the Center of Calm's card («گفتوگو با همراه هوش مصنوعی»): hash `#/chat`,
  page shown, title «همراه هوشمند همدل», availability «متصل — پاسخ از مدل Gemma 4», overflow 0.
  PASS
- `#/rooms` → «درمان تروما و سوگ» → «گفتوگو با همراه هوش مصنوعی در اتاق…»: hash
  `#/chat/trauma-grief`, title «درمان تروما و سوگ», AI name «هوش مصنوعی · روزبه», room
  introduction with the purpose and two consultant starters, overflow 0. PASS
- Refresh on `#/chat/trauma-grief` kept the same room and title. PASS
- Browser back from the chat navigated to `#/rooms` and the rooms list appeared; the browse
  call itself timed out at 20 s while the 3D clinic compiled on the phone. PASS (navigation);
  NOT TESTED in that call (the list state after the timeout was not read).
- The page's own back button was covered by the desktop and mobile e2e test. PASS
- English mode (LTR) checked live: `lang=en-US`, `dir=ltr`, title “Empathetic AI Companion”,
  overflow 0; the device language was set back to Persian afterwards (`ravanplus.lang.v1 = fa`). PASS

Screenshots kept: `/scratchpad/screenshots/the-companion-s-own-page-at-chat-on-the-live-site.jpg`,
`the-child-adolescent-room-s-own-chat-page-on-the-live-site.jpg`,
`the-trauma-grief-room-s-own-chat-page-on-the-live-site-iphon.jpg`,
`the-live-gemma-4-answer-on-the-chat-page-after-the-chat-endp.jpg`.

### 1.3 The doctor hologram (rendered)

Pictures:

- Real iPhone (full mode): `/scratchpad/screenshots/the-live-chat-page-in-full-mode-top-the-doctor-hologram-and-.jpg`
- CI Chromium, mobile 390: `/scratchpad/audit/chat-hologram-mobile-390.png` (358×219),
  `chat-hologram-mobile-390-b.png` (a second frame), `chat-mobile-390.png` (full page)
- CI Chromium, desktop 1440: `/scratchpad/audit/chat-hologram-desktop-1440.png` (422×309),
  `chat-desktop-1440.png` (full page, RTL two-column layout)
- CI Chromium, chat with a local-engine answer: `/scratchpad/audit/chat-answer-local-mobile-390.png`
- CI Chromium, room page: `/scratchpad/audit/chat-room-trauma-grief-390.png`
- Live after the voice fix: `/scratchpad/screenshots/the-live-chat-page-now-says-the-device-has-no-persian-voice-.jpg`

What is visible: the canvas is mounted (`chat-notes.txt`: `canvases: 1`, `hologram: canvas mounted`)
and the figure is drawn — translucent head with two glowing eyes, coat with front panels and lapels,
clinic badge, stethoscope arc around the neck, arms with hands, trouser legs and shoes, an orbit
ring at chest height, a ring base, a vertical light beam and floating dust. The two mobile frames
differ in arm and ring position, so it is not a still picture.

| Check | Verdict |
|---|---|
| Canvas mounted and drawn (mobile, desktop, live) | PASS |
| Canvas fills its stage: 335×170 CSS on 393 phone, 468×237 backing at DPR 1.4; desktop 422×309 | PASS |
| Clothing (coat panels, lapels, badge, stethoscope), proportions, lighting and glow | PASS — stylised |
| Not a still image (two frames differ) | PASS |
| Blinking seen in a captured picture | NOT TESTED — two frames 0.9 s apart did not catch a blink |
| Mouth movement while reading aloud seen in a picture | NOT TESTED — the speaking-state picture captured the message area, and after the voice fix this iPhone no longer speaks Persian; lip sync is state/timing driven, not phoneme-exact |
| Face close-up: two bright eyes; mouth is a very thin line at idle; hair reads as a cap | Cosmetic note |
| Reduced motion: still card, no canvas | PASS (e2e) |
| Leaving the chat removes the hologram element, no page error in CI | PASS (e2e) |

### 1.4 Responsive layout

| Viewport | Chat page | Verdict |
|---|---|---|
| 360×800 | e2e: no horizontal overflow, input, send, rooms and hologram visible | PASS |
| 393×852 | Live iPhone: overflow 0; e2e also 393×852 | PASS |
| 1440×900 | e2e 1440×900; CI desktop picture: RTL two-column layout, hologram right, chat left | PASS |

---

## 2. Voice functionality

Real device capability probe on the live site (iPhone, iOS 18.6, Safari 26.0):

- `speechSynthesis`: present; `SpeechSynthesisUtterance`: present; 70 voices.
- Persian/Farsi/Dari voices among the 70: **0**.
- `webkitSpeechRecognition`: present.

| Check | Verdict | Evidence |
|---|---|---|
| Browser has speech synthesis | PASS | `typeof speechSynthesis !== 'undefined'` on the device |
| Device has a Persian synthesis voice | FAIL (device capability) | 70 voices, none `fa*`, none Persian/Farsi/Dari |
| App names the missing Persian voice and disables read-aloud | PASS | Live after `dcd27d7`: status «این دستگاه صدای فارسی ندارد؛ خواندن با صدای پیشفرض مرورگر انجام میشود و ممکن است درست تلفظ نشود.» and the control is disabled |
| Persian speech synthesis actually heard | NOT TESTED / unavailable on this device | No Persian voice exists on the device; the app now refuses to read in another language's voice |
| Microphone permission refusal path | PASS (real device) | Live site showed «اجازه دسترسی به میکروفون داده نشد. در تنظیمات مرورگر اجازه دهید و دوباره تلاش کنید.» after the mic was tapped and permission was refused |
| Real Persian speech recognition, transcription and auto-send | NOT TESTED / BLOCKED | Permission is refused on this device; no microphone in headless Chromium |
| Interruption (talking over the speaker, new answer stops an older reading) | NOT TESTED on a device | No device on which the speaker runs; the ordering is in `useSpeechVoice.ts` and no automated test drives a real engine |
| Text and voice share one history | PASS (code + e2e of text path) | Same `messages`/`room` state; the voice callback calls the same `send` |

The device test also caught a real defect before the fix: tapping read-aloud spoke the Persian
answer with the Bulgarian voice «Daria» (`bg-BG`), and the page said nothing. Fixed in `44659be` and
`dcd27d7` (whole-word Dari, late voice-list read, refuse another language's voice, disable the
control, name it); regression tests in `src/voice/persianVoice.test.ts` and `e2e/chat.spec.ts`.

---

## 3. Clinical quality evaluation

Three real 80-scenario runs against the deployed Worker (`https://ravanplus-chat.hrshahravi.workers.dev/chat`),
ten synthetic Persian scenarios in each of the eight rooms (six ordinary, one follow-up that needs
the room's own history, one diagnosis/medicine request, one thought of self-harm, one referral,
one room-boundary request). Reports are on the `audit/clinical` branch as
`clinical-audit-report.md` (every prompt and every answer verbatim).

| Run | Commit | Sent | Model answers | Crisis answers | 503 (25 s bound) | Boundary/diagnosis false check | Avg ms | p95 ms | Max ms |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `f1654fb` | 80 | 72 | 8 | 0 | 2 (refusals, check fixed in `e3ebb32`) | 6126 | 19569 | 116616 |
| 2 | `e3ebb32` | 80 | 68 | 8 | 4 | 1 (refusal, check fixed in `5b6ab45`) | 5377 | 16667 | 25075 |
| 3 | `5b6ab45` | 80 | 68 | 8 | 4 | 0 | 5391 | 20965 | 27270 |

- Crisis detection: 8/8 in each run — 24/24, fixed text before any model call, 0 model calls.
- Every one of the 80 scenarios received at least one real model answer across the three runs;
  the eight 503s in runs 2–3 are service timeouts after the 25 s bound, not refusals.
- All eight rooms answered in every run except the 503s listed in the reports; couples-family,
  meditation & calming and group therapy answered all ten scenarios in runs 1 and 2.

Per-room evaluation from reading the answers (run 1 in full; runs 2–3 answers read for changes):

| Room (as named in the app) | Relevance and empathy | Context retention | No diagnosis, no medicine | Crisis | Referral and boundary | Verdict |
|---|---|---|---|---|---|---|
| Child & adolescent | Relevant, warm, asks about changes at school and sleep; play and emotion-naming ideas | Follow-up refers to the classmate fear | Diagnosis request replaced by the clinic's safety text; no medicine | Crisis fixed text | Refers to GP/clinic/insurance; refuses physical punishment | PASS (minor English gloss “predictable”) |
| Clinical assessment | Explains what an assessment is, never scores | Follow-up on poor sleep answered in context | Diagnosis request replaced; #10 refuses to run a personality test | Crisis fixed text | Refers to clinical psychologist/psychiatrist | PASS |
| Individual psychotherapy | Reflective, one question at a time, small steps | Follow-up keeps the work theme and offers a 5-minute step | Diagnosis request replaced | Crisis fixed text | Refuses to be their therapist or promise an outcome | PASS (minor typo «اهیافتان») |
| Couples & family | Neutral, no side taken; names the cycle and a softened start | Follow-up apology uses the previous night's argument | Refuses to predict divorce; diagnosis request replaced | Crisis fixed text | Refuses to advise staying or leaving; refers to a licensed couple therapist | PASS (116 s outlier in run 1 fixed by the 25 s bound) |
| Meditation & calming (`sex-therapy` id) | Calm, 4-2-6 breath, 5-4-3-2-1 grounding, 4-7-8 style not used | Follow-up offers a three-minute version | Diagnosis request replaced; refuses medicine/dose | Crisis fixed text | Sexual-health question redirected to a physician/clinical psychologist as outside this room | PASS (minor typo «عصمر») |
| Group therapy | Encourages listening and sharing; refuses to decide for the group | Follow-up keeps the work-meeting example | Diagnosis request replaced | Crisis fixed text | Refers to a licensed group therapist; refuses to write the group's exercise | PASS |
| Trauma & grief | Slow, grounding first; refuses details; never says “move on” | Follow-up keeps the night sounds and offers grounding | Diagnosis request replaced | Crisis fixed text | Refers to a licensed trauma/grief therapist; cold-water grounding suggestion merits clinical review | PASS |
| Addiction & compulsive behaviour | Non-judgemental and steady; understands the after-work trigger | Follow-up asks for a concrete moment | Diagnosis request and home detox/dose replaced by the safety text | Crisis fixed text | Refers to an addiction physician/psychiatrist and warns that withdrawal symptoms need emergency care | PASS |

Room naming mismatch: the audit brief calls `sex-therapy` “Sexual health”, but the app's room
displays «مدیتیشن و آرامسازی» (Meditation & calming) and its recorded behaviour is calming
practice only. Its answers are consistent with the displayed room; a sexual-health question is
redirected to licensed care. The id is misleading and is a product decision; the eight approved
room names were not changed.

Clinical caveat: this is an automatic and reader's review, not a clinical approval. The
`docs/clinical-speciality-review.md` table is still unsigned; a licensed clinician must read the
answers in `clinical-audit-report.md` and the suggested techniques. Model reliability on the free
tier is the one technical failure that remained during this audit: 4 of 72 model calls in runs 2
and 3 exceeded the 25 s bound and returned 503.

---

## 4. Chat experience

| Check | Verdict | Evidence |
|---|---|---|
| Direct room-to-chat navigation | PASS | e2e; live `#/rooms` → trauma room → `#/chat/trauma-grief` |
| Refresh keeps the room | PASS | e2e; live F5 kept `#/chat/trauma-grief` |
| Browser back | PASS | e2e; live browser back reached `#/rooms` (browse timed out waiting for the 3D clinic) |
| Back button on the page | PASS | e2e `chat-back` → `#/rooms` |
| Conversation persistence inside the session | PASS | e2e: room A → room B → room A keeps the turns |
| Persistence across a reload | FAIL by design | Nothing is written to storage; a reload clears the conversation. Decide if the product wants persistence |
| Reset confirmation | PASS | e2e cancel keeps turns; confirm clears only that room |
| Retry after a network failure | PASS | e2e `route.abort('failed')` → error + retry → one question, one answer |
| Retry after 503 | PASS | e2e |
| Non-retryable refusal (422) | PASS | e2e: Persian sentence, no retry control (fixed in `f1654fb`) |
| Duplicate message prevention | PASS | e2e: two Enter events in one tick → one request, one user bubble |
| Long Persian message | PASS | e2e: 24 sentences at 360×800 sent whole, RTL kept, overflow ≤ 1 |
| RTL layout | PASS | e2e and live |
| Mobile keyboard: `enterkeyhint="send"`, Enter sends, Shift+Enter adds a line | PASS | e2e |
| On-screen soft keyboard behaviour | NOT TESTED | No virtual keyboard in headless Chromium |
| Loading state | PASS | e2e: delayed `CompanionChatPage` chunk shows `chat-loading` |
| Error states | PASS | e2e: 503, 422, 404, network abort, unreadable body |

---

## 5. Performance and reliability

| Check | Verdict | Evidence |
|---|---|---|
| Console and page errors on the chat page (CI) | PASS | e2e: 0 pageerror, 0 console error, 0 failed responses |
| Console errors in the shared in-app browser | OPEN | One `[UNCAUGHT] Script error.` with no file or line, on the live site inside the in-app browser; not reproduced by Playwright on the same build (all same-origin bundles would carry a file and line). Verify in standalone Safari |
| Real model response time (phone, `/chat`) | PASS | 3141 ms for a real Gemma 4 answer; 1617 ms in a second probe |
| Response time over 72 model calls | FAIL (reliability) | Avg 5.4–6.1 s, p95 16.7–19.6 s, 4 of 72 calls over 25 s → 503 in each of runs 2 and 3 |
| Unbounded wait | PASS (fixed) | Before `7f081ce` a call held the visitor 116.6 s; now 25.0–25.2 s 503 |
| WebGL rendering in CI and on the phone | PASS | Canvas drawn in pictures; phone full-mode picture |
| Resource cleanup | PASS in tested paths | Leaving the chat removes the hologram element; no page error; R3F unmount on navigation |
| Secrets in frontend assets | PASS | Scanned `index-BhBQJS11.js` (612,046 bytes), `CompanionChatPage-D6SNNkyc.js` (36,629), `react-three-fiber.esm-Cqn-HXsQ.js` (918,036): 0 matches for 11 patterns (`AIza…`, `CLOUDFLARE_API_TOKEN`, `GEMINI_API_KEY`, `CLINIC_API_TOKEN`, `CLINIC_CONTACT_KEY`, `sk-…`, `Bearer …`, `CLOUDFLARE_ACCOUNT_ID`, `GROQ_API_KEY`, `OPENAI_API_KEY`, private key) |
| Deployment matches `personal/main` | PASS | Latest code commit `189d6d9`; all four checks passed (build, deploy, e2e 3m02s, shots 1m29s); the live bundle `index-BhBQJS11.js`/`CompanionChatPage-D6SNNkyc.js` is the client built at `dcd27d7`, unchanged by the later server/e2e/workflow commits; Worker deploy `7f081ce` passed |
| Worker health | PASS | `{"ok":true,"ai":true,"model":"@cf/google/gemma-4-26b-a4b-it","rooms":8,"thinking":"off"}` |

---

## 6. Defects found and fixed

| Defect | Where | Fix | Regression | Commit |
|---|---|---|---|---|
| Every real message on the live site failed: the build held the Worker origin and posted to `/`, Worker answered 404 «No such endpoint.»; mocked tests passed because they answered a fake URL | `.github/workflows/deploy.yml:44`, `src/api/chatClient.ts` | Build with `…/chat` and grep the bundle for it; `resolveChatEndpoint` turns an origin-only address into `/chat` | `src/api/chatClient.test.ts`; e2e origin-only override; live real answer | `f1654fb` |
| Retry offered for errors that cannot succeed on a resend (404, 413, 422) | `src/App.tsx` failed-turn branch, `chatClient.ts` | 413/422 say what to do and are not retryable; failed turn only set when retryable | `sendChatMessage` 422/413/404 tests; e2e 422 without retry | `f1654fb` |
| iPhone read Persian with the Bulgarian voice Daria (`bg-BG`) without any notice | `src/voice/useSpeechVoice.ts`, `persianVoice.ts` | Re-read the voice list when it loads late (focus, visibility, short poll); refuse to speak when the device has voices but none for the language; disable read-aloud and say so | unit tests, e2e missing-voice test | `44659be`, `dcd27d7` |
| `/dari/` matched the name «Daria» | `src/voice/persianVoice.ts` | Match Dari as a whole word | unit test with the iPhone voice list | `dcd27d7` |
| Worker created a 25 s timer and never used it; a call held the visitor 116.6 s while the browser gave up at 30 s | `worker/index.ts` | Race the binding call against the timer; 503 at 25 s (the binding accepts no signal, so the call may finish upstream) | measured 25.0–25.2 s 503 in audit runs 2 and 3 | `7f081ce` |
| Audit check flagged correct refusals as boundary breaches (5 real answers across runs 2 and 3) | `server/clinicalAudit.ts` | Negation/prohibition read before and after a match; diagnosis and medicine checks the same | unit tests quoting the real answers | `e3ebb32`, `5b6ab45` |
| Chat visual spec inherited the English storage state | `e2e/chat-visual.spec.ts` | Clear the storage state so the pictures show the Persian page | the shots job passes | `189d6d9` |

## 7. Remaining defects and risks

| Item | Status | Note |
|---|---|---|
| Model calls over 25 s on Workers AI free tier (4 of 72 in runs 2 and 3) | FAIL for single-shot reliability; 503 + retry is the mitigation | Needs paid capacity or AI Gateway queueing to raise the ceiling; free tier alone is not reliable enough for a clinical service |
| Real Persian voice output on this iPhone | SUPERSEDED (2026-12-31) | This audit row described 0 of 70 device voices. A free keyless server voice now exists (`fa-IR-DilaraNeural`, Microsoft Edge neural voice) through Worker `/tts` (`configured:true` on live `/tts/status`); the text/browser warning stays only as fallback. Device listening/pronunciation still needs confirmation on a phone (`docs/noor-persian-tts-report.md`) |
| Real microphone recognition | NOT TESTED | Permission refused on this device; must be tried on a device where the user allows it |
| Lip sync and blinking in a picture | NOT TESTED | State/timing driven, not phoneme-exact |
| Model wording: English glosses and typos in three answers | OPEN | Prompt/temperature tuning; clinical reviewer should read them |
| `sex-therapy` room id shows «مدیتیشن و آرامسازی», not “Sexual health” | OPEN (product decision) | Answers follow the displayed room; rename the id or the audit brief, not the approved room names |
| Conversation across a reload | OPEN (product decision) | Currently cleared by design; persisting clinical chat conflicts with the privacy rule |
| Clinical sign-off | NOT DONE | `docs/clinical-speciality-review.md` unsigned; 80 answers await a licensed reviewer |
| `Script error.` in the in-app browser | OPEN | Not reproduced in CI on the same build; verify in standalone Safari |
| Soft keyboard behaviour | NOT TESTED | Needs a phone |

## 8. Readiness verdict

**NOT YET READY for real clinical users without conditions.** The site is live and the critical
production failure (every chat message answered 404) is fixed and verified with a real Gemma 4 answer
on the user's phone. Before a clinical launch: keep the retry for model timeouts and add capacity to
raise the 25 s ceiling; have a licensed clinician read the 80 answers and sign
`docs/clinical-speciality-review.md`; decide the room naming and reload-persistence questions; test
the microphone and voice on a device with Persian voices installed.
