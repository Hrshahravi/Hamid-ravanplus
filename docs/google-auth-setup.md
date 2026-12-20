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
    `DELETE /me/case` (every version, every share and its access log),
  - `GET/POST /me/shares` (`consent: true` required; a record from the child
    and adolescent room also requires `guardianConsent: true`, and the log
    records `granted_with_guardian_consent`), `DELETE /me/shares/:id`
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

**Current deployed state (checked on 2026-12-21):** `GET /health` answers
`{"ok":true,"ai":true,"model":"@cf/google/gemma-4-26b-a4b-it","rooms":8,"db":false,"google":false}`.
The token can deploy the Worker and reach Workers AI, but Cloudflare answered
`Authentication error code 10000` for `/d1/database`, so the D1 binding was left
out of that deploy. Anonymous sessions, stored conversations, the case file and
therapist sharing therefore answer 503 in the published UI until the token can
use D1. The UI names that state instead of pretending it saved anything.

To unblock it: edit the Cloudflare API token in the dashboard to add
**D1:Edit** (the existing Workers Scripts and Workers AI permissions stay),
store it as the `CLOUDFLARE_API_TOKEN` GitHub secret, and run the Worker deploy
workflow again. The workflow creates `ravanplus-auth`, applies the schema and
writes its id into `wrangler.toml` before deploying.

No new Cloudflare secret is needed for anonymous sessions: the token is random
and only its hash is stored, so there is no signing secret.

## Creating the first therapist account

The `therapists` table is empty. A share is refused until the clinic creates the
colleague's row with their own access code. The `id` is the id used in
`src/data/therapists.ts` (for example `hatami`), so the chosen colleague in the
share form and the signed-in colleague are the same person.

Hash the access code on a computer (the code itself is never stored):

```bash
node -e "console.log(require('crypto').createHash('sha256').update(process.argv[1]).digest('hex'))" 'the-clinic-code'
```

Then, after the D1 binding exists, insert the row with the printed hash:

```bash
npx wrangler d1 execute ravanplus-auth --remote --command \
  "INSERT OR REPLACE INTO therapists (id, display_name, directory_id, access_code_hash, created_at) VALUES ('hatami', 'منیره حاتمی', 'hatami', '<printed-hash>', CAST(strftime('%s','now') AS INTEGER) * 1000);"
```

The therapist signs in on the consultation page's «ورود درمانگر» panel with
`the-clinic-code`, sees only records the visitor explicitly shared with that id,
and the visitor can revoke any share afterwards. Keep the code out of source
control and out of the browser bundle.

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

- The case-file and therapist-sharing screens are wired into the consultation
  page, but their live account calls are **BLOCKED** by the missing D1 binding
  described above. The browser E2E suite exercises the UI against the Worker's
  HTTP contract; the live `/session` and `/me/*` calls still answer 503.
- No therapist account has been created yet: `therapists` is empty until the
  clinic records one (with its own access code hash). A share to an unseeded
  therapist is refused by the Worker with «No such therapist.», and no screen may
  pretend the share worked.
- Google sign-in is prepared but answers 503 until the OAuth client exists; it
  is always optional and never blocks the anonymous conversation.
- No paid service or external voice provider is used by this account work.
