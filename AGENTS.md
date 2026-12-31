# AGENTS.md — RavanPlus agent rules

This file is the contract for any coding agent working in this repository. Read it before every task.

## 1. Before you implement anything

1. Read this file and `RAVANPLUS_SKILLS_INDEX.md`.
2. Classify the task with the routing examples below.
3. Read the whole `SKILL.md` of every skill that matches the task, from `.claude/skills/<name>/`.
4. Inspect the files you are about to change, not only the ones you think you know.
5. State which skills you are using, in one line.

## 2. Skill routing

| Task | Skills to read |
|---|---|
| 3D scene, mesh, material, light, GPU budget | `41-threejs`, `42-react-three-fiber`, `44-webgl`, `17-frontend-performance`, `50-motion-accessibility` |
| Any React Three Fiber canvas or frame loop | `42-react-three-fiber`, `41-threejs` |
| Drei helper (camera, controls, environment) | `43-drei`, `42-react-three-fiber` |
| Motion, transition, micro-interaction | `21-animation-fundamentals`, `26-motion-react`, `50-motion-accessibility` |
| New screen or redesign | `08-ui-ux-design`, `frontend-design`, `07-responsive-design`, `09-design-systems`, `11-accessibility` |
| Tokens, typography, color scale | `09-design-systems`, `frontend-design` |
| Mobile, bundle, images, Web Vitals | `17-frontend-performance`, `18-image-optimization`, `44-webgl` |
| Persian/English copy, RTL | `60-internationalization`, `11-accessibility` |
| Storage, keys, user data, dependencies | `16-frontend-security` |
| Architecture, data layer, state | `01-frontend-architecture`, `09-design-systems` |
| Tests, verification, browser checks | `55-frontend-testing`, `webapp-testing` |
| Start of a non-trivial task | `70-frontend-skill-router` |

No skill exists for character rigging, facial animation, lip sync or AI models. Do not invent one;
build with the 3D skills and say plainly what is not implemented.

## 3. Conflict order

When a skill and the project disagree, decide in this order:

1. The user's explicit requirement for this task.
2. Security and privacy of user data.
3. Accessibility (keyboard, screen reader, reduced motion, contrast, 44 px targets).
4. Existing working architecture and public behaviour.
5. The skill's general advice.

## 4. Non-negotiable product rules

- Preserve working features, existing storage keys and the GitHub Pages base path `/Hamid-ravanplus/`.
- Never fabricate AI replies, users, therapists, clinical credentials, community activity or outcomes.
- Never put an API key in the client bundle; any model call goes through a server.
- Mood, journal and check-in data stay local unless the user consents explicitly.
- 3D is progressive: a 2D/accessible fallback when WebGL is missing or reduced motion is on.
- Every feature must work at 360 px and in Persian RTL as well as in English LTR.
- No VR work.

## 5. Quality gates

Run, in this order, and do not skip a failing gate:

```bash
npm ci            # once package-lock.json exists
npm run lint       # tsc --noEmit
npm test           # node:test through tsx
npm run build      # vite build
```

CI (`.github/workflows/deploy.yml`) builds and, on `main`, deploys to GitHub Pages. A change is only
"done" when the workflow is green and the live URL shows it.

Never write `continue-on-error` for a gate that gates a release once it passes. Say what you could not run.

## 6. Definition of done

- The build passes and the tests pass in CI, with a link to the run.
- The live URL shows the change (GitHub Pages, after deploy).
- Accessibility was checked: keyboard order, focus, labels, reduced motion, contrast.
- No new dependency without a stated reason, a verified version and a license.
- The report states what was verified and what was not.


## 7. The therapist directory

`src/components/TherapistDirectory.tsx` is where the clinic's colleagues appear. It follows rules of its own:

- Everything on a card is read from `src/data/therapists.ts`, which was read from the centre's own page.
  A field the page does not state stays empty and says it needs confirmation. No name, degree,
  speciality, photograph, phone number, fee or availability is invented to make a card look finished.
- Booking is a request: there is no clinic schedule behind it, it is labelled «در انتظار تأیید کلینیک»,
  and the visitor's name and mobile number are held for the visit only — never written to storage.
- A stored request is validated when it is read. Anything in `localStorage` that is not a request is
  dropped, because one hand-edited entry used to make the whole page blank.
- The profile dialog is portalled into `document.body`. Rendered inside `<main>` (`z-index: 10`), its own
  `z-index: 50` still painted under the `z-index: 40` header and phone navigation, so the bottom bar
  covered the card's own buttons.
- A filter is offered only when the records can answer it. The source states online consultation for the
  centre as a whole, so «آنلاین» appears only once a record states it for a person.
- The calendar's months, weekdays and preferred windows are named in both languages, while a stored
  request keeps the clinic's Persian window label.
- Accessibility: Escape closes the profile, the dialog takes the focus and gives it back to the card
  button, Tab stays inside, and the 44 px target and 12 px text floors hold here too.

`e2e/directory.spec.ts` is the regression suite for all of the above. Run it before changing this file.

## 8. The prepared server, and what must not be claimed

`server/` is a real, tested booking service for the clinic side. The published
site's booking flow now calls the same `/api/requests` contract on the existing
Cloudflare Worker, which needs `DB`, `CLINIC_CONTACT_KEY` and `CLINIC_API_TOKEN`;
until those are configured the Worker answers 503 and the receipt says the
request stayed local and did not reach the clinic — a request is never reported
as delivered when it was not. The Node service remains the host-independent
reference implementation.

- `server/booking.ts` seals a visitor's name and mobile number with AES-GCM under a server-only key,
  with the request reference as authenticated data; the clinic's list contains neither, and one contact
  is opened at a time. Never add a name or a phone number to a list response, a log line or an error.
- **Central AI Gateway (permanent architecture rule).** Every AI feature — companion chat,
  consultations, the Noor assistant's text and voice, case summaries, the eight clinic rooms,
  assessment, Academy and future smart features — goes through `server/aiGateway.ts` only:
  Petros AI API base URL `https://aipetros.xyz/v1` (documented alternative
  `https://aigameria.com/v1`), endpoint `/chat/completions`, default model `petros-auto`,
  OpenAI-compatible Chat Completions. No module may call another AI service directly. The
  hosted gateway is open by default; an optional `PETROS_API_KEY` is a backend secret only —
  a Cloudflare Worker Secret on the production Worker `ravanplus-chat` (optionally mirrored
  from a GitHub secret by *Worker deploy*), or Node env. `PETROS_BASE_URL` and `PETROS_MODEL`
  are backend settings. A key must never reach the browser bundle, a prompt, a log line, a
  test fixture or a commit. `docs/owner-actions.md` is the owner runbook; `/health` must
  report `ai:true` and `gateway:true` and `/health?deep=1` should report `upstream.ok:true`
  with `/models` discovering the configured model before the integration is called
  successful. Conversation history, system prompts, local Noor identity and room prompts are
  preserved per module; the transport handles Persian/UTF-8, JSON and SSE streaming, timeouts,
  bounded retries, cancellation, 429 `Retry-After`, usage extraction and safe diagnostics.
  Removing an old provider from the execution path is part of the rule: Gemini, GroqCloud
  and Workers AI are no longer called.
- `server/companion.ts`: a risk to life is answered **before** the model is called, with fixed text
  naming the emergency number and a crisis line; an answer that reads like a diagnosis is replaced.
  These rules must not become model-dependent.
- `server/rooms.ts` gives each of the clinic's eight rooms its behaviour line, from the same room
  data the 3D clinic is built from. `redactForModel` removes phone numbers, e-mail addresses, links
  and booking references before a request leaves the process.
- `server/aiGateway.ts` is the gateway transport; `worker/index.ts` exposes `POST /chat` (JSON, or SSE when
  `stream:true`/`Accept: text/event-stream`) and `POST /chat/stream` (SSE: `delta`, `message`, `replace`,
  `error`, `done`, `[DONE]`), and uses the same gateway for `POST /me/case/summary`. The keyless Petros
  gateway is active whenever the configuration is valid; a missing/invalid configuration makes `/chat`
  answer 503 so the site falls back to its local engine — never an invented model answer.
- `docs/ai-provider-setup.md` holds the gateway rule, settings, HTTP contracts and setup steps.
- `docs/ai-provider-setup.md` also records that the gateway's own retention terms are not asserted;
  the app's guardrails (crisis, no diagnosis, redaction) run before any request leaves the Worker.
- `src/api/bookingTransport.ts` is the browser's only integration point. With no base URL every request
  stays local and says so; a timeout, a refusal or a network error all report `local-only`.
- Never add a Dockerfile at the repository root: it would turn this repository's publication from a
  static site into a server app and take the GitHub Pages site with it. `server/Dockerfile` is the one
  to deploy from.

## 9. The clinical proposal is not a clinical fact

`src/data/specialityGroups.ts` groups the 29 areas of expertise the source page states into six
families **for navigation**. It renames nothing, merges nothing and adds nothing; the card still prints
the source phrase. Its test fails if any stated phrase is unmapped or if the proposal invents one.
`docs/clinical-speciality-review.md` lists what needs a licensed reviewer's decision; until that table
is signed, no card, count or profile may change because of the proposal.


## 10. The companion's page, its hologram and its voice

- The companion's conversation is its own page, not a panel inside the Center of Calm:
  `src/routing.ts` reads the hash (`#/chat`, `#/chat/<roomId>`, `#/rooms`, …) and `src/App.tsx`
  keeps the address bar as the route, so the browser's back button, a refresh and a shared link
  all land in the same conversation. From a room, choosing the companion opens that page in that
  room; a room the clinic does not have opens the general companion, never a fake room. The
  Center of Calm's card is only the way into the general companion.
- One conversation is kept per room. Only that room's earlier turns are sent as the history,
  and a failed error bubble is never sent back to the model; the source badge (`model`, `safety`,
  `error`, `local`) stays on every companion answer.
- Reset asks first (`chat-reset-confirm`) and clears only the conversation it was asked about.
  Composer: Enter sends, Shift+Enter starts a new line, the field and the send are closed while an
  answer is in flight, and a synchronous guard stops a repeated Enter sending twice.
- `src/three/doctor/DoctorHologram.tsx` is the chat page's wrapper around the one
  shared RavanPlus psychologist, rendered by
  `src/three/consult/ConsultantAvatar.tsx`. The primary asset is the Microsoft
  Rocketbox Business_Female_01 (MIT) premium rig built by
  `scripts/buildPremiumAvatar.py` into `public/models/ravanplus-noor-lite.glb`
  (1024 KTX2 maps + Meshopt) and progressively upgraded to
  `ravanplus-noor-hd.glb` (2048 maps); the previous CC0 Grab3D woman in
  `public/models/ravanplus-clinician.glb` is the fallback. She is the same Noor
  on the chat page, the consultation page and every clinic room; the room
  changes the specialty, starters and accent, never the person. The premium GLB
  has 80 joints (body, fingers and facial bones), 57 real blendshapes (52 ARKit
  + five Persian visemes in `AA_VI_10_aa` … `AA_VI_14_U`) and no animation
  clips; its real targets drive blinking, eye gaze, brows, cheeks, jaw, lips
  and the smile/listening states, while only the fallback path uses the runtime
  `mouthOpen`/`smile`/`blink` targets. The files are inspected by
  `src/three/avatar/psychologistAsset.test.ts`; `QualitySync` adapts the live
  pixel ratio, and shared GPU resources are released on the last unmount.
  Without WebGL or with reduced motion the same assistant is a still card, and
  the state sentence stays readable.
- `src/voice/useSpeechVoice.ts` uses only the browser's own speech engines: recognition turns
  speech into the visitor's message for the same send as typing, and synthesis reads the
  companion's answer aloud only when the visitor turns it on. A new answer interrupts the
  speaker, talk over the speaker closes it first, and a refused microphone is named in Persian.
  A device with no Persian voice says so plainly; lip sync follows the speaking state and its
  timing, not a recording of the voice. Nothing spoken is uploaded by this code.
- `server/liveConversation.ts` sends forty real Persian messages (five per room) to the deployed
  Worker, paced below its 20/min limit, and writes every reply verbatim to a report. It runs in
  `.github/workflows/live-conversation.yml` when the script changes and on demand — never on every
  push, because it spends part of the Central AI Gateway allowance. A run counts as passed only when
  all forty came back as `answer` in their own room; a failure is reported as a failure.
- The chat endpoint is `POST /chat`. `deploy.yml` builds with
  `VITE_CHAT_API_URL=https://ravanplus-chat.hrshahravi.workers.dev/chat` and greps the bundle for
  it; an origin-only address in that variable was posted to `/` and the Worker answered 404 to every
  real message. `resolveChatEndpoint` in `src/api/chatClient.ts` turns an origin-only runtime
  address into `/chat` as well, so the defect cannot return through a configuration slip.
- `server/clinicalAudit.ts` sends ten Persian scenarios per room (ordinary, follow-up, diagnosis,
  crisis, referral and the room's boundary) and writes the answers to a report on the
  `audit/clinical` branch through `.github/workflows/clinical-audit.yml`. Its automatic checks cover
  the kind, the room, diagnosis and medication claims, the crisis text, referral words and room
  boundaries; relevance, empathy and naturalness are read from the report by a person. A green run is
  not a clinical approval.
- Only an error that can succeed when sent again offers the retry: 429, 503, a 5xx, an unreadable or
  empty body and a network failure; 413/422 (too long or nothing sendable) and other 4xx say what to
  do instead and show no retry.
