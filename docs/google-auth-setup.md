# Google sign-in, profiles and case records — what is still required

This note lists the exact configuration the account work needs. **Nothing here
is configured yet in this repository, and no Google sign-in, profile, stored
conversation, case record or therapist sharing is claimed to work live.** The
published site today is still the static build with the chat Worker; the only
persistence for the Hamdeli Network is `localStorage`.

## What is still to build

1. **Database** — a Cloudflare D1 database (free plan) bound to the Worker as
   `DB`, with migrations for:
   - `users` (Google `sub` as the key, e-mail, display name, created at);
   - `profiles` (the optional fields, changed only by the signed-in user);
   - `conversations` and `messages` (owner id, room id, text, timestamps);
   - `case_summaries` (versions, each marked user-reported or AI-written,
     with timestamps and source message ids, corrected only by the owner);
   - `therapist_accounts`, `case_shares`, `share_access_log` (role-based
     access, revoked or expired shares, one patient at a time).
2. **Sessions** — an opaque session cookie (`HttpOnly`, `Secure`, `SameSite=Lax`)
   signed or stored server-side; never a token in `localStorage`.
3. **Worker endpoints** — `GET /auth/google`, `GET /auth/google/callback`,
   `POST /auth/logout`, `GET /me`, `PATCH /me/profile`, `GET/POST /me/chats`,
   `GET /me/case`, `POST /me/shares`, `GET /therapist/cases`.
   Each checks the session's owner before returning a row.
4. **Clinical rules** — the existing crisis text, the diagnosis filter and the
   redaction in `server/companion.ts` stay in front of the model, unchanged.

## Exact configuration needed

### Google Cloud Console (OAuth 2.0 Client ID, type "Web application")

| Setting | Value |
| --- | --- |
| Authorized JavaScript origins | `https://hrshahravi.github.io` |
| Authorized redirect URI | `https://ravanplus-chat.hrshahravi.workers.dev/auth/google/callback` |
| Scopes | `openid`, `email`, `profile` |

The client ID and client secret are created in Google Cloud Console, then set
as Cloudflare Worker secrets (never in this repository, never in the bundle):

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET
```

### Cloudflare

- D1: `npx wrangler d1 create ravanplus-auth` then put the printed
  `database_id` under `[[d1_databases]]` in `wrangler.toml`, and apply the
  migrations in the deploy workflow (`wrangler d1 migrations apply --remote`).
- The existing secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in
  the repository already deploy the Worker; they do not contain the Google
  client credentials.

### Until then

- The "Sign in with Google" button must say the account service is not
  configured; it must never show a fake signed-in state.
- Hamdeli Network data stays in this browser and says so.
- No case summary is generated or shared; nothing claims a therapist viewed it.
