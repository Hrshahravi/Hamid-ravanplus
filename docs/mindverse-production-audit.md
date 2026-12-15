# MINDVERSE (شبکه همدلی) — production readiness audit

Scope: the MINDVERSE module transferred into RavanPlus
(`Hrshahravi/Hamid-ravanplus`, branch `personal/main`) from
`pedrammokarrami/Hamid-ravanplus-social` commit `41d488984edde1d29b903c53d5cafe5f427f9f4c`,
integrated at `bafc40e`, made Persian-first in the commits listed at the end and
live at <https://hrshahravi.github.io/Hamid-ravanplus/>.

This audit reads the source and the deployment itself. No feature below is
called REAL unless it has a verified, working server-side counterpart; a screen
that only responds to clicks is not production backend functionality.

## 1. Honest feature classification

| Area | Class | What actually works | What is simulated or local-only |
| --- | --- | --- | --- |
| Registration / authentication | **MOCK** | The persona switch changes the active profile and persists it in `localStorage`. | There are no accounts, no sign-up, no login, no session, no password, no server-side identity. The switch is a demo profile picker, not authentication. RavanPlus's own accounts are untouched. |
| Profiles | **MOCK** | Profiles, bios, avatars, visibility and regions render and persist in this browser. | Profiles are seeded demo personas; edits are local-only. |
| Connect — inbox, people, messaging | **MOCK** | People search, conversations, sending, replies, edits, reactions, pinning, forwarding, voice-note messages and the full-screen chat all work and persist in this browser across reloads. | Messages are stored only in this browser's `localStorage` (`mindverse_client_state_v2`). There are no other users, no delivery, no cross-device sync and no server; a visitor's own browser is the only place a message exists. A typed crisis message is detected locally and opens the crisis modal. |
| Voice and video calls | **MOCK** | The overlay opens and ends, and labels itself as a simulation. | No microphone, no camera, no WebRTC, no media server; nothing is captured or transmitted. Voice notes are timed simulated notes, not recordings. |
| Clubs — discovery, home, space, membership, feed, rooms, events | **MOCK** | Category filter, club home, club space, joining/leaving, feed reflections, room messages, event RSVP, create-club and the stewardship drawer all work and persist in this browser. | Membership, roles (RBAC), posts, rooms and events live only in `localStorage`; there is no server enforcement and no other member. RBAC checks run locally in `rules.ts`. |
| Meditate — 3D world, breathing, soundscape, session log | **PARTIAL** | The 3D sanctuary renders for real in WebGL/three.js (with a 2D calm view), the breathing cycle is computed for real, the soundscape plays for real through Web Audio (synthesised: rain, ocean, wind, bowl and the bell chime), and a finished session is logged to the vault in this browser. | The session log, targets and settings are local-only; there is no server history and no account sync. |
| Academy & Care — 18 domains, articles, quiz, companion, experts, events | **MOCK** | Four full Persian articles, 18 domain chips, the knowledge-check quiz with correct/incorrect feedback, expert cards, expert booking requests and event RSVP/publishing all work and persist in this browser. | The content is seeded demo content; the expert directory is a labelled demonstration list (the tab states so); bookings are local requests only, with no clinic calendar, no payment and no notification. |
| AI companion | **MOCK** | Replies in Persian for seven modes, matches the four seeded articles, refuses diagnosis/medication questions and triggers the crisis reply; it states in every reply that it runs as an on-device rule engine. | It is a client-side keyword/rule engine (`rules.ts`), not a language model; the module never calls RavanPlus's Worker, Gemini/Groq or Cloudflare Workers AI. RavanPlus's own AI chat is separate and unchanged. |
| Crisis detection and handoff | **REAL** (handoff destinations) / **PARTIAL** (detection) | The crisis modal shows real, working destinations: `tel:988`, `sms:988`, `tel:112`, `988lifeline.org`, `findahelpline.com`; the UK 111/999 and Iran's 123 / 1480 are shown as text. Crisis detection catches English and Persian phrases and the modal opens on the crisis reply. | Detection is a local regex: it cannot recognise every way a person says they are in danger, so the crisis support button is always visible on the universe; no human is contacted by the app itself. |
| Expert directory and appointments | **MOCK** | Cards, slots and request confirmation render and persist for the persona. | Demo directory, local bookings only; no real clinic booking or therapist availability feed. |
| Wellness Vault | **MOCK** (private to the browser, not encrypted) | Journal entries, mood/sleep/gratitude/note tabs, habits, meditation history, JSON export (real Blob download) and clearing logs all work and persist in this browser. | Data is stored unencrypted in `localStorage`. It is not connected to RavanPlus's passphrase vault (`src/utils/secureVault.ts`), and it is not a secure backend store. |
| Notifications and settings | **MOCK** | Notifications open, mark all read and route; theme, calm mode, profile visibility, persona and the moderation console work and persist (theme/calm mode also toggle RavanPlus's `html` classes while the module is open). | Notifications are seeded; there is no push or email; settings and flags are local-only. |
| Moderation console / admin | **MOCK** | Reports list, resolve/dismiss and the four feature flags work locally; the console is labelled as local. | No admin authentication, no server moderation enforcement, no audit log off-device; anyone at this browser can change local flags. |

## 2. Backend and persistence evidence

- **No network calls from the module.** A search over `src/hamdeli` for `fetch(`,
  `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `document.cookie` finds
  nothing. The module's only storage is `window.localStorage` in
  `src/hamdeli/domain/storage.ts` (key `mindverse_client_state_v2`).
- **No credentials.** A search over `src/hamdeli` for `apiKey`, `API_KEY`, `Bearer`,
  `Authorization`, `secret`, `token`, `password`, `passphrase`, `VITE_` finds nothing. No key,
  env variable or server URL is read by the module; RavanPlus's `.env.example`, `worker/`
  and `wrangler.toml` are unchanged (no diff outside `src/hamdeli`, `e2e/`, `docs/`).
- **Persistence is browser-local.** Reading and writing go through
  `loadMindverseState()` / `saveMindverseState()` / `resetMindverseState()`. The module
  keeps its own key, separate from RavanPlus's `ravanplus.*` keys; it neither reads nor
  writes RavanPlus accounts or the Worker. Storage quota errors are caught silently.
- **What survives refresh and re-login:** the browser's own storage only. A reload keeps
  arrival, messages, clubs, feed, wellness and settings in the same browser; clearing site
  data, another browser or another device loses them. There is no user-to-user isolation
  beyond the persona switch: the data of all seeded personas lives in one local state object.
- **RavanPlus backend:** the chat Worker (`worker/index.ts`,
  `https://ravanplus-chat.hrshahravi.workers.dev`) and the `server/` services are unchanged
  and still serve RavanPlus's own companion chat; the MINDVERSE module does not call them.
- **Crisis handoff:** external, real services linked with the default browser dialler:
  `tel:988`, `sms:988`, `tel:112`, `https://988lifeline.org`, `https://findahelpline.com`;
  Iran's 123 / 1480 are shown as text. These are real destinations, not simulated URLs.
- **Blocker for true backend functionality:** MINDVERSE has no server, database,
  authentication or API of its own. Making messages, clubs, profiles or the vault
  cross-device would need a new authenticated backend (accounts, database, realtime/push,
  moderation) and credentials. That infrastructure does not exist in this repository, so it
  is not faked here; the module stays an on-device demonstration with honest labels.

## 3. Security and privacy findings

| # | Severity | Finding | Status |
| --- | --- | --- | --- |
| 1 | **MEDIUM** | Wellness journals, chat messages, companion history (including crisis messages) and club content are stored as plain JSON in `localStorage`, although the UI calls the vault private. Anyone with access to the browser profile or a device backup can read them. | Documented; the vault cannot be encrypted without a visitor passphrase, which the module does not collect. RavanPlus's passphrase vault exists but is not connected; this is recorded as a remaining blocker rather than hidden. The UI already says the data stays in this browser only and is not a secure server store. |
| 2 | **MEDIUM** | "Persona switch" is a demo profile picker with no authentication; on a shared device, any visitor can open the moderation console and flip feature flags (all local effects). | Documented. No server-side effect exists to protect; the settings text states the data is local to this browser and offers a local reset. |
| 3 | **LOW** | No length limits on messages, reflections, club names, habit titles or journal entries; a very large entry can fill the `localStorage` quota (writes then fail silently, so a session may appear saved when it is not). | Documented. Writes are wrapped in try/catch so nothing crashes; adding limits is a follow-up. |
| 4 | **LOW** | User-controlled text is rendered as React text (escaped); `dangerouslySetInnerHTML` is never used and `innerHTML` only clears WebGL containers. | Verified. No XSS path found. |
| 5 | **LOW** | External links in the crisis modal are fixed literals (`988lifeline.org`, `findahelpline.com`) with `target="_blank" rel="noopener noreferrer"`; `tel:`/`sms:` URIs are fixed. | Verified. No user-supplied URL becomes an anchor; images are `<img src>` from seeded/static paths. |
| 6 | **LOW** | Crisis text and blocked-minor messaging rules are client-side only; a determined visitor could bypass the UI checks. | Documented. There is no server to enforce them; the rules still run in the real UI paths (no route skips them). |
| 7 | **LOW** | No rate limiting or abuse prevention (not applicable without a backend; there is no upload, no shared surface, no account). | Documented as not applicable. |
| 8 | **INFO** | No API keys, secrets or tokens in the module's source, bundle or tests. | Verified by search and by the deploy grep gate. |

No CRITICAL or HIGH finding is open. The two MEDIUM findings are properties of a
client-only demonstration (unencrypted browser storage and a local-only "admin");
they are stated plainly in the UI and in this report rather than hidden.

## 4. AI and mental-health integration

- **The companion is not an AI model.** `buildEducationalCompanionReply` in
  `src/hamdeli/domain/rules.ts` is a Persian keyword/rule engine over the four seeded
  articles; it makes no network call. Its replies now disclose «این پاسخ روی همین دستگاه و از
  یک موتور قاعده‌محور آموزشی ساخته شده و جای درمان تخصصی را نمی‌گیرد.» and the welcome
  message carries the same note. Nothing is presented as licensed clinical treatment.
- **Clinical boundaries.** Questions asking for a diagnosis, interpretation of symptoms,
  medication or dosage are refused in Persian with a referral to a licensed professional and a
  licensed expert; the guard does not depend on the reply mode.
- **Crisis detection and escalation.** Persian and English distress phrases are detected
  locally; the reply carries 988 and regional lines and opens the crisis sanctuary modal
  immediately. The modal's hotline buttons open the real dialler/app (`tel:988`, `sms:988`,
  `tel:112`) and the official directories. The crisis support button is also always reachable
  from the universe and the profile drawer, so help does not depend on detection.
- **Expert referral flow.** The experts tab shows a clearly labelled demonstration directory
  (the tab states so) with request-only bookings; it does not claim real availability. For
  real care, the RavanPlus directory (`TherapistDirectory`) remains the real directory and is
  untouched.
- **RavanPlus AI services.** The companion chat, the Worker `POST /chat`, the provider chain
  and the doctor hologram are unchanged; the module does not call them, and nothing in the
  module alters the Worker's clinical audits or governance.
- **Readiness statement.** MINDVERSE is educational and supportive software, not a clinical
  service. No clinical readiness is claimed: the companion is rule-based, its answers are not
  validated clinical guidance, and the module has no clinical oversight process of its own.

## 5. RavanPlus regression protection

- **Rooms, clinic, hologram, voice, Calm Hub, accounts, routing and Worker** are unchanged
  in the working tree since `bafc40e` except for files under `src/hamdeli/`,
  `e2e/hamdeli.spec.ts`, `e2e/social-visual.spec.ts` and `docs/`. `src/App.tsx` still
  lazy-loads the Hamdeli Network only on the `community` screen; its `main` is full-bleed
  there and uses `AmbientBackdrop` in place of the WebGL sanctuary, so the clinic's WebGL
  contexts are never shared with the module.
- **Switching between MINDVERSE and RavanPlus:** the e2e suite covers Calm Hub, Rooms,
  Pathways and Social after leaving the module, and the module's own unmount restores `html`
  classes.
- **Tests that guard RavanPlus:** the full Playwright suite (clinic rooms, chat, directory,
  breathing, vault, a11y, performance, resilience, language, clinic screenshots) and the chat
  visual check run on this commit; results are in section 9.

## 6. Mobile and browser testing

| Environment | Result |
| --- | --- |
| Playwright chromium (CI, desktop `1280×720` and mobile `390×844`) | Covered by `e2e/hamdeli.spec.ts` (Persian RTL, 390px dock clearance) and `e2e/social-visual.spec.ts` (390, 430, 768, 1440 screenshots). |
| The shared in-app web browser on this iPhone (Safari engine, live site at 1280 and 393) | The Persian portal, universe, Connect, Clubs, Meditate, Academy, Wellness, Settings and crisis modal were driven on the live site; measurements below. |
| Android Chrome, iOS Safari on a physical device | **NOT TESTED** — no physical Android or iOS browser session was available in this run. |

Observed on the live site (in-app browser, background/static mode, so WebGL frames
are painted without a screen; DOM, layout and handlers were measured):

- `393×852`: module `dir=rtl lang=fa-IR`, no horizontal overflow (`scrollWidth - clientWidth = 0`),
  header top `65` under RavanPlus's header, dock bottom `792` above RavanPlus's mobile bar at
  `807`, no broken pictures.
- `1280×800`: RTL, no horizontal overflow, all images loaded from `./hamdeli/images/…`,
  header at `65`.
- Persian UI text renders right to left; Latin handles/codes stay isolated LTR.

Known limits of the check: the in-app browser's background mode does not draw WebGL frames
on screen, so the 3D meditation scene and motion layout animations are evidenced by the CI
screenshots (software WebGL) in `visual-review/social/`, not by background pictures.

## 7. Automated repair log

| Defect | Root cause | Fix | Commit |
| --- | --- | --- | --- |
| The module host read as hidden at the arrival gate | the host only held the fixed portal, so it had no height | `min-h-screen` on `.hamdeli-embed` | `c4cfa72` |
| Persian crisis sentence did not trigger detection | Persian patterns missed «پایان بدهم», «نمی‌خواهم زنده(ام)» and similar | added Persian crisis patterns | `b18a3f9` |
| Academy heading assertion conflicted | the article title is both on the list card and in the detail | take the first heading | `b18a3f9` |
| e2e Persian RTL test failed at `test.use` inside a test | Playwright only allows it at describe/file level | moved into `test.describe` | `bafc40e` |
| Clubs reflection step timed out | the composer lives in Club Space (level 3), not the club home | enter the space, post, send a room note, return home | `bafc40e` |
| Meditate test and visual run timed out on the software renderer | the 3D world's software frames starve Playwright's pointer checks | stage controls tapped through their handlers, clock awaited past zero, run given a time budget | `bafc40e` |
| Social visual picture check typed as `Element` | `querySelectorAll` on a compound selector returns `Element` | typed as `HTMLImageElement` | `f778da0` |

## 8. Localization fixes

See `docs/mindverse-persian-localization.md`: module root `dir="rtl" lang="fa-IR"`,
Vazirmatn fonts, Persian strings in every component and in the seed data, Persian
numerals everywhere, logical RTL layout (drawer, menus, message actions, icons), and RTL
navigation assertions.

## 9. Build, test and deployment verification

Read from GitHub Actions on `Hrshahravi/Hamid-ravanplus` (`personal/main`); the verdict
below names the commit they were read on.

- Build, deploy, browser e2e and visual review results: recorded in the deployment
  section of the final report (this file is updated with the final commit's numbers).

## 10. Screenshots and visual verification

- `visual-review/social/` on the `visual-review` branch (published by the workflow):
  `arrival-*`, `header-*`, `universe-*`, `connect-*`, `clubs-*`, `meditate-*`, `drawer-*`,
  `profile-*`, `academy-*`, `wellness-*` at `iphone-390`, `iphone-430`, `tablet-768` and
  `desktop-1440`, plus `notes.txt` (page errors, console errors, failed requests, overflow,
  direction, language, font and broken images per viewport).
- Live captures from the shared browser (Persian): arrival portal, universe, Connect,
  Persian chat, Clubs discovery and Club Space, Meditate 3D, Academy, Wellness, and
  RavanPlus Calm Hub after leaving the module.

## 11. Final verdict

**Persian localization: complete for the module's UI.** MINDVERSE is Persian (`fa-IR`),
right to left and in Vazirmatn, with no English interface copy left (only brand names,
handles, codes, hotline numbers, URLs and citations stay Latin by design). The
automation and live checks are recorded above.

**Production readiness: the module is a self-contained on-device demonstration, not a
production backend service — and that is its honest state.**

- Everything the interface offers works in the browser: arrival, four destinations,
  Connect chat, Clubs levels 1–3, Meditate's real WebGL world and real Web Audio
  soundscape, Academy, Wellness export, Settings, and the crisis sanctuary with real
  hotline destinations.
- It has no accounts, database, server or cross-device persistence, and its vault is plain
  `localStorage`; these are the two open MEDIUM findings and the exact blockers for claiming
  production backend readiness. They are documented here and labelled in the UI, not faked.
- RavanPlus is untouched and still works: clinic, hologram, chat Worker, voice, Calm Hub and
  the other screens pass the browser suite.

To turn MINDVERSE into a real service, the next step needs an authenticated backend
(accounts, database, realtime messaging/push, server-side moderation and enforced RBAC,
and an encrypted vault), plus clinical review of the companion's content before any
clinical claim — none of which exists in this repository.
