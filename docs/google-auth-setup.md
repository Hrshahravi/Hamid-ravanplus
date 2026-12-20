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
  `account_merges`.
- `worker/index.ts` — endpoints on the existing Worker:
  - `POST /session` (new anonymous id + cookie), `GET /session`,
  - `GET/PATCH /me/profile` (optional fields, validated server-side),
  - `GET/POST /me/conversations`, `GET/DELETE /me/conversations/:id/messages`,
  - `POST /chat` (unchanged safety order; stores the exchange when a session
    cookie is present, with `conversationId` in the body and reply),
  - `GET /me/case`, `POST /me/case/summary` (Workers AI summary of the
    visitor's own words, a new version; user statements and the AI
    interpretation are stored apart), `PATCH /me/case/:id/correction`,
  - `GET/POST /me/shares` (`consent: true` required), `DELETE /me/shares/:id`
    (revocation), each access logged in `share_access_log`,
  - `POST/DELETE /therapist/session` (access code, hashed), `GET
    /therapist/cases` (only active, consented shares assigned to that
    therapist; logs `viewed`; transcripts only when the share includes them),
  - `GET /auth/google` and `/auth/google/callback` (code flow, state cookie,
    Google userinfo) and `POST /auth/google/merge` (an anonymous record and a
    Google account that already exists are merged only after the visitor's
    explicit confirmation; the Google account's own records are never
    overwritten).
- `src/api/accountClient.ts` — the browser's calls, always with credentials.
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

No new Cloudflare secret is needed for anonymous sessions: the token is random
and only its hash is stored, so there is no signing secret.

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

- No profile, case-file or therapist-sharing screen is wired into the published
  UI yet; the endpoints exist and are tested only indirectly (unit tests cover
  the pure helpers; the live API is checked through `/health` and `/session`).
- No therapist account has been created yet: `therapists` is empty until the
  clinic records one (with its own access code hash).
- No paid service or external voice provider is used by this account work.
