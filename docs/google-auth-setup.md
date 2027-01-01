# Anonymous-first accounts: what works now, and what still needs credentials

**Anonymous by default.** A visitor starts a conversation with no name, e-mail,
phone or Google account. The Worker makes an opaque id and an HttpOnly, Secure
session cookie (`rp_session`, `SameSite=None` for the github.io → workers.dev
cross-site call); the database stores only the token's SHA-256. No identity is
derived from an IP address, a browser fingerprint or a device characteristic,
and no session token is kept in `localStorage`.

## Implemented in this repository

- `worker/schema.sql` — idempotent D1 tables: `users`, `sessions`,
  `therapist_sessions`, `profiles`, `conversations`, `messages`,
  `case_summaries`, `therapists`, `case_shares`, `share_access_log`,
  `account_merges`, `account_merge_requests`.
- `worker/index.ts` — endpoints on the existing Worker:
  - `POST /session` (new anonymous id + cookie), `GET /session`,
  - `GET/PATCH /me/profile` (optional fields, validated server-side),
  - `GET/POST /me/conversations`, `GET/DELETE /me/conversations/:id/messages`,
  - `POST /chat` (unchanged safety order; stores the exchange when a session
    cookie is present, with `conversationId` in the body and reply),
  - `GET /me/case`, `POST /me/case/summary` (Central AI Gateway summary of the
    visitor's own words, a new version; user statements and the AI
    interpretation are stored apart), `PATCH /me/case/:id/correction`,
    `DELETE /me/case` (every version, every share and its access log),
  - `GET/POST /me/shares` (`consent: true` required; a record from the child
    and adolescent room also requires `guardianConsent: true`, and the log
    records `granted_with_guardian_consent`), `DELETE /me/shares/:id`
    (revocation), each access logged in `share_access_log`,
  - `POST/DELETE /therapist/session` (access code, hashed), `GET
    /therapist/cases` (only active, consented shares assigned to that
    therapist; logs `viewed`; transcripts only when the share includes them),
  - `GET /auth/google` and `/auth/google/callback` (code flow with PKCE S256
    and a state cookie, Google userinfo; the Google e-mail must be verified),
    `POST /auth/google/merge` (an anonymous record and a
    Google account that already exists are merged only after the visitor's
    explicit confirmation; the pending ids live behind a hashed one-time token
    and the Google account's own records are never overwritten; a brand-new
    empty anonymous record needs no prompt), `GET /auth/status` (whether Google
    is configured and whether this session is linked) and `POST /auth/logout`
    (clears the session and starts a fresh anonymous one; the linked history is
    kept on the server). Signing in or merging retires the browser's old session
    token. The OAuth return target is validated against
    `APP_URL` (default `https://hrshahravi.github.io/Hamid-ravanplus/`) so the
    visitor returns to the live app page instead of the bare github.io origin.
  - Every state-changing request (`POST`, `PATCH`, `DELETE`) that carries an
    `Origin` header must come from `ALLOWED_ORIGIN` or from the Worker's own
    origin; a foreign origin gets 403, which closes cross-site form/fetch CSRF
    while `SameSite=None` session cookies are in use. Login, merge, summary,
    export, account deletion, conversation writes, model discovery and deep
    health checks have their own per-address/per-account rate limits, and the
    in-memory rate-limit map is swept so it cannot grow without bound. OAuth
    HTML pages send a restrictive Content-Security-Policy, `X-Frame-Options:
    DENY` and `Referrer-Policy: no-referrer`; Google token and userinfo calls
    time out after 8 seconds.
  - `POST /api/requests` (visitor booking request, sealed contact and D1
    storage; answers 503 when the database or `CLINIC_CONTACT_KEY` is not
    configured), `GET /api/requests` (clinic token, no name or phone number),
    `GET /api/requests/:reference/contact` (clinic token, one sealed contact)
    and `PATCH /api/requests/:reference` (clinic token, status only).
- `src/api/accountClient.ts` — the browser's calls, always with credentials.
- `src/components/GoogleAccountPill.tsx` — the optional Google sign-in pill on
  the chat page, the consultation page header and inside the private case file:
  it reads `/auth/status`, links to the Worker OAuth flow with the current page
  as `next` so the visitor returns where they were, shows the signed-in name
  with a sign-out button, and explains plainly when the server has no Google
  OAuth credentials yet instead of opening an error page.
- `src/components/PrivateCasePanel.tsx` — the private case file on the
  consultation page: make a summary, correct it, delete it, choose one
  therapist, see the exact summary, tick explicit consent (and the guardian's
  consent for a child or adolescent record), include messages optionally,
  revoke access, and a therapist sign-in that shows only the records shared
  with that therapist. The therapist cookie is HttpOnly, Secure and
  `SameSite=None`, so it travels with the cross-site clinic fetch; no therapist
  code or case data is kept in `localStorage`.
- `src/components/ConsultationPage.tsx` — the conversation history can delete a
  stored conversation; switching rooms never carries one room's turns into
  another.
- `src/App.tsx` — creates the anonymous session when the companion page opens,
  restores this room's latest stored conversation (messages labelled by
  source), continues the same conversation, and clears it on reset.

## Deployment

`.github/workflows/worker-deploy.yml` creates the D1 database
`ravanplus-auth` when it does not exist (with the existing
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets), writes its real
id into `wrangler.toml` before `wrangler deploy`, and applies
`worker/schema.sql`. Without the Cloudflare secrets the Worker still deploys
and the account endpoints answer 503 honestly.

**Deployed state:** `GET /health` answers with `ok:true`, `provider:"petros"`,
`model:"petros-auto"` (or the backend's `PETROS_MODEL`), and `ai:true`/`gateway:true`
whenever the Worker has a valid gateway configuration. The Petros AI gateway is open
by default, so no secret is required; `PETROS_API_KEY` is optional (Cloudflare Worker
Secret, optionally mirrored from the same GitHub secret by *Worker deploy*). Without a
valid configuration `/chat` answers 503 so the site uses its local engine.
The Cloudflare token can deploy the Worker; if it cannot use D1, Cloudflare
answers `Authentication error [code: 10000]` for `/d1/database`, the D1 binding
is left out of that deploy, and anonymous sessions, stored conversations, the
case file, therapist sharing and the booking API answer 503 in the published UI
until the token can use D1. The UI names that state instead of pretending it
saved anything. Owner steps: `docs/owner-actions.md`.

To unblock D1: edit the Cloudflare API token in the dashboard to add
**D1:Edit** (the existing Workers Scripts permission stays), store it as the
`CLOUDFLARE_API_TOKEN` GitHub secret, and run the Worker deploy workflow again.
The workflow creates `ravanplus-auth`, applies the schema and writes its id into
`wrangler.toml` before deploying.

The booking API additionally needs two GitHub repository secrets, copied to the
Worker by the deploy workflow without being printed: `CLINIC_API_TOKEN` (the
clinic's own bearer token) and `CLINIC_CONTACT_KEY` (base64 of 32 random bytes,
used to seal visitor contact details). Until both exist, `POST /api/requests`
answers 503 and the site's receipt says the request stayed local and did not
reach the clinic. `VITE_BOOKING_API_URL` is set to the Worker origin in
`deploy.yml`; only a `sent-to-clinic` response is shown as delivered.

The workflow log currently also reports `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` as not configured; `/auth/google` answers 503 honestly.
The therapist provisioning workflow needs `THERAPIST_ACCESS_CODE` as a GitHub
secret; until D1 is available no therapist row is created.

No new Cloudflare secret is needed for anonymous sessions: the token is random
and only its hash is stored, so there is no signing secret.

## Creating the first therapist account

The `therapists` table is empty. A share is refused until the clinic creates the
colleague's row with their own access code. The `id` is the id used in
`src/data/therapists.ts` (for example `hatami`), so the chosen colleague in the
share form and the signed-in colleague are the same person.

The access code is provisioned securely: it is read from the repository secret
`THERAPIST_ACCESS_CODE` (or from stdin locally), never printed, hashed with
SHA-256, and only the hash is written to D1 by the **Provision therapist access
code** workflow:

```bash
THERAPIST_ACCESS_CODE='the-clinic-code' npm run therapist:provision -- --id hatami
```

Or run the **Provision therapist access code** workflow from GitHub Actions with
the therapist id (for example `hatami`). The name and directory id come from the
public directory, so no invented colleague can be provisioned. Keep the code out
of source control and out of the browser bundle. Until the workflow succeeds,
the table stays empty and a share is refused by the Worker with «No such
therapist.».

## Google sign-in — still blocked on credentials

The OAuth code is prepared; it answers 503 «ورود با گوگل هنوز تنظیم نشده است»
until a Google Cloud OAuth client exists.

| Setting | Value |
| --- | --- |
| Client type | Web application |
| Authorized JavaScript origin | `https://hrshahravi.github.io` |
| Authorized redirect URI | `https://ravanplus-chat.hrshahravi.workers.dev/auth/google/callback` |
| Scopes | `openid`, `email`, `profile` |

Create it in Google Cloud Console, then add `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` as **GitHub repository secrets**; the Worker deploy
workflow copies them to the Worker with `wrangler secret put` (never printed,
never committed, never in the bundle). A Google identity is only an optional
link, never a requirement to talk.

## Not yet

- Google sign-in needs a Google Cloud OAuth web client (`GOOGLE_CLIENT_ID` and
  `GOOGLE_CLIENT_SECRET` GitHub repository secrets copied to Worker secrets by
  the deploy workflow). Until then `/health` reports `google:false`, the Google
  pill is still visible and explains on tap that Google sign-in is not switched
  on, and anonymous accounts, conversations, booking, directory and local
  journal features keep working normally.
- The OAuth redirect returns to `APP_URL` (the live `/Hamid-ravanplus/` site)
  or the current app page passed as the validated `next` parameter.
- No paid service or external voice provider is used by this account work.
