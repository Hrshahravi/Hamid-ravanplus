# Production persistence report

Date: 2026-12-31
Repository: `https://github.com/Hrshahravi/Hamid-ravanplus` (branch `main`)

This report covers the production persistence work: Cloudflare D1 deployment, anonymous
accounts, persistent profile, conversation recovery across refreshes and rooms, psychological
case records, Petros-backed case summaries, and consent-based therapist sharing. It records
only what was actually observed; production persistence is currently **blocked by a missing
Cloudflare D1 permission on the deployment token**, so live `db:true` is not claimed.

---

## 1. Commits and deployment state

Code commits pushed to `personal` (`Hrshahravi/Hamid-ravanplus`):

- `aca71f4` — `feat(persistence): harden D1 deploy, profile persistence and account tests`
- `5444536` — `fix(account): match the frontend conversation deletion route in the Worker`
- `79f2ea6` — `test(account): verify therapist endpoint authentication rejects missing or invalid credentials`

A documentation commit follows this report; it contains no code change.

| Deployment / check | Result |
| --- | --- |
| `build` workflow: `npm run lint` (tsc) + `npm test` + Vite build | **PASS** on `79f2ea6`, job `163861842949` (304 tests passed) |
| GitHub Pages deploy | **PASS** on `79f2ea6`, job `163862169223`; frontend with the new profile panel is published |
| Worker deploy (`ravanplus-chat`) | **FAILED as intended** on `79f2ea6`, job `163861842225`: the Cloudflare API token cannot list D1 databases (`Authentication error [code: 10000]`). The workflow now fails clearly **before uploading** and does **not** remove the D1 binding. |
| Browser E2E | **FAILED on `79f2ea6`** (job `163861842123`, 9m53s): 97 passed, 2 skipped, 1 failed — the only failure was a Playwright strict-mode locator ambiguity in the new `e2e/persistence.spec.ts` (two elements contained the message text); the product behaviour itself worked. The locator was fixed in the following test-only commit. |
| Visual review shots | **PASS** on `79f2ea6` (job `163863427721`, 10m43s); no 3D/clinic/avatar visual code changed |

Why the Worker deploy failed: the token lacks **Account → D1 → Edit**. The workflow emits both
the error annotation `D1 permission missing` and a job summary explaining that no Worker was
uploaded, the D1 binding was not removed, and exact owner steps are required. The previous
production Worker therefore remains live with its earlier code and `db:false`. The same failure
repeated on a rerun of the failed Worker deploy job (`163877469644`) on 2026-12-31.

---

## 2. Cloudflare D1 audit and deployment changes

Files audited and changed:

- `wrangler.toml` — keeps `[[d1_databases]]` with binding `DB` and database `ravanplus-auth`.
  The placeholder id remains in the repository by design; the deploy replaces it in the runner
  and now asserts that the placeholder is gone before uploading.
- `worker/schema.sql` — verified as a complete, idempotent migration: all persistence tables,
  indexes and constraints are present and reapplying it preserves existing rows.
- `.github/workflows/worker-deploy.yml` — rewritten database preparation:
  1. Fails with a clear annotation and summary when `CLOUDFLARE_API_TOKEN` or
     `CLOUDFLARE_ACCOUNT_ID` is missing.
  2. Lists D1 databases. If D1 permission is missing, fails with an explicit
     `D1 permission missing` annotation and summary (no upload, no binding removal).
  3. If `ravanplus-auth` is absent, creates it; if present, reuses it.
  4. Writes the real database id into `wrangler.toml` and verifies the placeholder is gone.
  5. Applies `worker/schema.sql` remotely.
  6. Generates and applies the therapist directory seed (`scripts/seedTherapists.ts`), which
     uses `INSERT OR IGNORE` and an empty access-code hash for every listed colleague so any
     selected therapist can receive a share; provisioning still sets the real code hash.
  7. Deploys the Worker with the `DB` binding.
  8. After deploy, requires `/health` to contain `ai:true`, `gateway:true`, `db:true`, and
     `POST /session` to return HTTP 200; otherwise it fails with a summary.
- `scripts/seedTherapists.ts` and `server/therapistProvisioning.ts` — seed generation added.
- `worker/schema.test.ts` — new migration tests (included in `npm test`, 304 total tests):
  - every table and index exists,
  - applying the schema twice is idempotent and keeps rows,
  - profile columns exist,
  - message sender, case-version uniqueness and booking mode/status constraints are enforced.

---

## 3. Implemented persistence and security behaviour

### Anonymous accounts and profile

- `POST /session` creates an opaque `anon_<uuid>` user and a 64-hex session token; only its
  SHA-256 hash is stored in D1. Cookie: `HttpOnly; Secure; SameSite=None; Path=/`.
- `GET/PATCH /me/profile` are owner-scoped; `sanitizeProfile` accepts only the documented
  optional fields and limits; empty values clear fields.
- New frontend **My profile** section in `src/components/PrivateCasePanel.tsx` (inside the
  private consultation case panel) lets the visitor review, edit, save and clear all optional
  fields. It loads from `GET /me/profile` on open and saves via `PATCH /me/profile`; it never
  stores secrets in browser storage.
- No Gmail/Google login is required; the Google link remains optional and its OAuth merge
  now requires the active anonymous session to match the merge cookie (a forged `rp_link`
  cookie alone cannot move or delete another user's records).

### Conversations across refreshes and eight rooms

- Worker stores conversations and messages per anonymous user with room id and ownership
  checks. The browser restores the latest conversation for the current room on opening
  chat/consultation and on refresh.
- Fixed a real route mismatch found by the new tests: the browser calls
  `DELETE /me/conversations/:id` but the Worker only matched `/me/conversations/:id/messages`.
  The Worker now accepts both forms and enforces ownership before deleting messages and the
  conversation.
- All eight rooms were exercised in tests and live:
  `child-adolescent`, `clinical-psychology`, `individual-therapy`, `couples-family`,
  `sex-therapy`, `anxiety-stress`, `trauma-grief`, `addiction`.

### Case records, summaries and therapist sharing

- Existing case summary flow preserved: selects only the visitor's own messages, sends them
  through the existing Petros gateway (`server/aiGateway.ts`, model `petros-auto`), stores a
  numbered version in `case_summaries`, and keeps the visitor's quoted words separate from
  the labelled AI interpretation.
- Added PII redaction before the case-summary prompt reaches Petros (`phone numbers, emails,
  links, booking references`), while the stored record keeps the visitor's own words.
- Profile and case endpoints validate input and ownership; corrections, delete-case and
  shares are owner-scoped; sharing requires explicit `consent:true`; child/adolescent records
  additionally require `guardianConsent:true`; shares can be expired and revoked; therapist
  access is limited to active, unexpired shares; access log records viewed/granted/revoked.
- Tested with in-memory SQLite D1 adapter and mocked Petros gateway (not live D1 because the
  production token currently lacks D1 permission).

---

## 4. Tests added and results

All in the 304-test suite that passed on `79f2ea6`:

- `worker/schema.test.ts` — schema tables/indexes/columns, idempotent migration preserving
  rows, message/case-version/booking constraints.
- `worker/account.test.ts` additions:
  - profile persistence, validation, clearing, isolation and session expiry;
  - all eight rooms: separate conversations, messages restored from a fresh request, distinct
    ids, ownership isolation, cross-user `conversationId` reuse creating a new conversation,
    deletion removing only the chosen thread;
  - case summary versioning, no-messages 422, gateway failure saving nothing, correction
    ownership;
  - sharing consent required, guardian consent required, owner-scoped summary/therapist,
    active/expired/revoked shares, therapist isolation, included messages limited to the
    shared summary's conversations, delete-case isolation;
  - therapist authentication required and invalid access code rejected;
  - Google merge binding to the active anonymous session.
- `server/caseRecord.test.ts` — PII redaction in the summary prompt.
- `server/therapistProvisioning.test.ts` — directory seed SQL is idempotent, escaped and has
  empty access-code hashes.
- `e2e/persistence.spec.ts` — real browser UI: room conversations persist across a full
  refresh and remain separate between rooms, using an in-memory Worker HTTP mock.
- `e2e/case-sharing.spec.ts` — profile fields save and restore after a full page refresh,
  alongside existing consent/share/revoke/delete flows.

These tests prove the Worker SQL/route/browser contract; they are **not** a substitute for
the live D1 check that is currently blocked.

---

## 5. Live production checks (actual HTTP responses)

Checked against the current live Worker `https://ravanplus-chat.hrshahravi.workers.dev`
on 2026-12-31:

`GET /health`:

```json
{"ok":true,"ai":true,"gateway":true,"provider":"petros","model":"petros-auto","baseUrl":"https://aipetros.xyz/v1","keyRequired":false,"keyConfigured":false,"rooms":8,"thinking":"off","db":false,"google":false,"booking":false,"clinic":false}
```

`POST /session`:

```text
HTTP 503
{"kind":"unavailable","problem":"The account database is not configured on this deployment."}
```

`GET /me/profile` and `GET /me/conversations` (no session because DB unavailable):

```text
HTTP 503
{"kind":"unavailable","problem":"The account database is not configured on this deployment."}
```

All eight rooms were also called live through the current Worker (two batches of four):

| Room | HTTP / kind | Model |
| --- | --- | --- |
| `child-adolescent` | 200 `answer` | `petros-auto` |
| `clinical-psychology` | 200 `answer` | `petros-auto` |
| `individual-therapy` | 200 `answer` | `petros-auto` |
| `couples-family` | 200 `answer` | `petros-auto` |
| `sex-therapy` | 200 `answer` | `petros-auto` |
| `anxiety-stress` | 200 `answer` | `petros-auto` |
| `trauma-grief` | 200 `answer` | `petros-auto` |
| `addiction` | 200 `answer` | `petros-auto` |

Petros AI connectivity remains active (`ai:true`, `gateway:true`, `provider:"petros"`,
`model:"petros-auto"`); Noor identity, rooms, 3D graphics, voice and Petros configuration were
not changed in this task.

---

## 6. Acceptance criteria status

| Criterion | Status | Evidence |
| --- | --- | --- |
| Production reports `ai:true` | PASS (live) | `/health` |
| Production reports `gateway:true` | PASS (live) | `/health` |
| Production reports `provider:"petros"` | PASS (live) | `/health` |
| Production reports `model:"petros-auto"` | PASS (live) | `/health` |
| Production reports `db:true` | **BLOCKED** | live `/health` is `db:false`; Worker deploy fails clearly with missing Cloudflare D1 permission |
| `POST /session` returns HTTP 200 | **BLOCKED** | live returns HTTP 503 `The account database is not configured on this deployment.` |
| User profile persists | **BLOCKED LIVE** | Worker + profile UI + in-memory/mocked E2E pass; live endpoint 503 |
| Conversations survive refresh and session recovery | **BLOCKED LIVE** | Worker + browser logic + in-memory/mocked E2E pass; live endpoint 503 |
| Case summaries generated and saved | **BLOCKED LIVE** | Petros gateway path + in-memory tests pass; live endpoint 503 |
| Therapist sharing only with consent | **BLOCKED LIVE** | consent/guardian/revoke/isolation tests pass; live endpoint 503 |
| All eight rooms continue working | PASS (live) | 8/8 HTTP 200 `answer` with room echo and `petros-auto` |

---

## 7. Unresolved blockers and owner action

1. **Cloudflare token lacks Account → D1 → Edit (production blocker).**
   - The token used as GitHub secret `CLOUDFLARE_API_TOKEN` cannot call `/accounts/***/d1/database`
     (`Authentication error [code: 10000]`, confirmed in job `163861842225` on `79f2ea6`).
   - Because of this the Worker deploy now fails clearly before upload; the previous Worker
     remains live with `db:false`.
   - Owner fix: edit the Cloudflare API token to add **Account → D1 → Edit** (keep
     **Workers Scripts → Edit**), update the GitHub **`CLOUDFLARE_API_TOKEN`** secret, and rerun
     **Worker deploy**. The workflow will create or reuse `ravanplus-auth`, write its id,
     apply `worker/schema.sql` and the therapist directory seed, deploy with the `DB` binding,
     and require `/health` `db:true` + `POST /session` 200 before succeeding.
   - Do not paste the token into chat, a commit, a log or an issue.
2. **Therapist portal access codes** require the **`THERAPIST_ACCESS_CODE`** repository secret
   and the *Provision therapist access code* workflow. Sharing to any listed colleague works
   from the seeded directory once D1 is live; portal sign-in still needs the provisioned code.
3. **Clinic booking secrets** `CLINIC_CONTACT_KEY` and `CLINIC_API_TOKEN` are absent; booking
   endpoints stay 503 even after D1 is fixed.
4. **Live persistence verification after permission fix** is still required: `POST /session`
   200, profile save/reload, conversation save/recovery across refresh, case summary save,
   consent share/revoke on the production D1 database. Until those are run, persistence is
   verified only by in-memory SQLite tests and mocked browser tests.
