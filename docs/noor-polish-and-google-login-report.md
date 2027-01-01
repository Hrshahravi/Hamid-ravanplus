# Noor visual polish, Google sign-in for history, and reliability review

This report covers the follow-up quality pass: making Noor friendlier and less
scary, adding optional Google sign-in for history, and fixing bugs found during
the general review.

## 1. Noor: friendlier, brighter digital-woman hologram

- `src/three/avatar/hologram.ts` was redesigned:
  - skin and clothing no longer sample their dark photographic textures; the face
    is now a clean luminous form (soft normal shading, Fresnel rim, scan lines,
    sweep, grid) rather than a shadowed mask;
  - eyes keep their own iris texture to stay readable and are rendered as
    bright cyan-white digital eyes; brows/lashes keep their alpha cut-out;
  - hair uses its alpha cut-out with lower opacity so it no longer reads as a
    heavy hood;
  - palettes are lighter (skin `#176a7a → #8bfcf4 → #f3fffe`) and the shared
    scan-line clock still animates chat, consultation and all eight rooms.
- `src/voice/avatarExpression.ts`: the neutral expression now carries a gentler
  smile (`smile 0.26`, softer brows, warmer cheek squint) so Noor looks friendly
  while idle rather than blank or stern.
- `src/three/consult/ConsultantAvatar.tsx`: the projector ring now spins around
  the vertical axis using a parent group (the earlier local-Z mutation could
  tilt it), soft floating data motes surround Noor, the stage overlay is
  brighter and less striped, and clone meshes no longer cast human shadows for
  the hologram material. The no-WebGL/reduced-motion still card is the cyan line
  hologram woman. Header comments were updated.
- `src/three/rooms/characters.tsx`: the same Noor remains in every room; the
  hologram material's shadow flags are respected after cloning.
- Refined HumanForge face configuration from the previous pass remains in
  `public/models/ravanplus-noor-hf.glb` (2.97 MB, 42,594 triangles, 34
  ARKit-mapped expressions, CC0 assets / MIT code).

## 2. Optional Google sign-in for history

### Worker (`worker/index.ts`, `worker/schema.sql`, `wrangler.toml`)

- Existing OAuth code flow kept; fixed the return target: the live app lives at
  `/Hamid-ravanplus/`, so the Worker now has `APP_URL` and a validated `next`
  parameter, returning the visitor to the page they came from instead of the
  bare `github.io` origin.
- A brand-new empty anonymous record no longer causes a merge prompt for a
  returning Google user on a new device; it is linked/replaced directly.
- Merge confirmation no longer trusts a JSON id cookie: a one-time random token
  is stored hashed in `account_merge_requests` with an expiry, and `/auth/google/merge`
  resolves the source/target ids from D1 after checking the signed-in anonymous
  session. This closes an account-takeover hole where a forged cookie could name
  another user id.
- New `GET /auth/status` reports whether Google OAuth is configured and whether
  the current session is linked (name/email only to that session).
- New `POST /auth/logout` clears the current session and starts a fresh anonymous
  session; the Google account and its stored history stay intact.
- Merging/account deletion now also moves `share_access_log` rows and cleans
  pending merge requests.

### Client and UI

- `src/api/accountClient.ts`: `googleAuthStatus`, `googleLogout`, and
  `googleAccountUrl(next)` (with current-page return).
- New `src/components/GoogleAccountPill.tsx`: optional Google sign-in pill shown
  on the chat page, consultation page header and private case file. It reads
  `/auth/status`, links to OAuth with the current page as `next`, shows the
  signed-in name/email with a sign-out button, and explains plainly when the
  server has no Google credentials yet instead of opening an error page.
  Anonymous use remains the default and nothing is required to chat.
- `src/components/ConsultationPage.tsx` history list and `src/App.tsx`:
  - clicking a stored conversation now opens that exact conversation (with its
    own messages and continuation id), not merely the newest thread of its room;
  - restored history is placed **after** the welcome message instead of before
    it, and language switching no longer triggers a duplicate auto-restore;
  - copy now refers to the account (anonymous or Google-linked) rather than only
    an anonymous account.
- `src/components/PrivateCasePanel.tsx`, `src/components/TrustCenter.tsx`:
  wording updated for optional Google-linked accounts; old optional-link text
  replaced by the shared pill.

### Live configuration note

Google OAuth still needs a Google Cloud web client. The deploy workflow already
copies `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` repository secrets to Worker
secrets; live `/health` currently reports `google:false`, so the UI shows the
honest explanation on tap until those two secrets are added. No paid service or
new provider was introduced.

## 3. Other bugs fixed in this pass

- One-tap microphone permission (previous pass) remains; one tap now asks for
  permission, then starts recognition automatically.
- Chat welcome/restored-history order fixed.
- Specific stored conversation opening implemented.
- Merge account-takeover fixed with hashed one-time merge tokens.
- Projector ring tilt bug fixed; hologram no longer casts a human shadow.
- Persian keyboard helper wording (`اینتر` / `شیفت+اینتر`) and account-deletion
  copy corrected; remaining accessibility labels localized.

## 4. Verification

- `npm run lint`, all unit tests (including new Worker schema/account/Google
  status/logout tests) and `npm run build` passed on the final code commit
  (deploy build job `164770690971`).
- Worker deployed with the new schema and endpoints; live
  `GET /auth/status` returns `{"ok":true,"configured":false,"signedIn":false,
  "name":null,"email":null,"db":true}` and the deployed chat page shows the
  Google pill and its honest Persian note when tapped.
- Voice QA workflow passed (job `164770690789`) with the hologram avatar and
  one-tap microphone flow.
- Chat visual renders were regenerated and inspected: the bright clean cyan
  hologram digital woman, projector ring, motes, Persian RTL chat and layout
  are all rendered correctly (screenshots: `visual-review/chat-mobile-390.png`,
  `chat-hologram-mobile-390.png`, `chat-face-mobile-390.png`).
- Full Playwright E2E suite: **PASS** (13m25s, job `164770690643`) — including
  new Google pill tests, one-tap microphone test, history restore, consultation,
  directory, booking, vault and all eight rooms.
- Live Google sign-in still needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
  configured as GitHub repository secrets (the existing Worker deploy workflow
  copies them to Worker secrets; live `/health` reports `google:false` until
  then). The button and full OAuth/merge/logout flow are ready and tested
  against the Worker contract.
- Physical-device microphone permission prompt and real-device frame rate were
  not re-tested here; the browser API path, automated stub test and CI
  SwiftShader render were verified.
