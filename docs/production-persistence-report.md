# Production persistence report

Date: 2026-12-31
Repository: `https://github.com/Hrshahravi/Hamid-ravanplus` (branch `main`)

This report covers the production persistence work: Cloudflare D1 deployment, anonymous
accounts, persistent profile, conversation recovery across refreshes and rooms, psychological
case records, Petros-backed case summaries, and consent-based therapist sharing. Production
persistence is now **live**: the Worker deploy at `b17096d` bound the D1 database
(`ravanplus-auth`) and the production verification workflow at `0af1693` passed 22/22 checks
against the real Worker (`db:true`). Remaining gaps are external secrets/owner decisions
(clinic booking secrets, therapist portal access code), listed in section 7.

---

## 1. Commits and deployment state

Code commits pushed to `personal` (`Hrshahravi/Hamid-ravanplus`):

- `aca71f4` — `feat(persistence): harden D1 deploy, profile persistence and account tests`
- `5444536` — `fix(account): match the frontend conversation deletion route in the Worker`
- `79f2ea6` — `test(account): verify therapist endpoint authentication rejects missing or invalid credentials`
- `d448daa` — `feat(app): add trust center, clinic queue, pre-session matching and account export/delete`
- `f608867` — `fix(e2e): disambiguate persisted message locators in persistence test`
- `b17096d` — `fix(ops): stabilize deploy/verify checks and narrow withdrawal screening false positive`
- `0af1693` — `feat(clinic): add booking status lookup and calendar export, fix live verify header`

Documentation commits contain no code change.

| Deployment / check | Result |
| --- | --- |
| `build` workflow: `npm run lint` (tsc) + `npm test` + Vite build | **PASS** on `0af1693`, job `163922514798` (34s) |
| GitHub Pages deploy | **PASS** on `b17096d`, job `163917873377` |
| Worker deploy (`ravanplus-chat`) | **PASS** on `b17096d`, job `163917527474` (50s): D1 `ravanplus-auth` bound, schema and directory seed applied, live `/health` `db:true`, `POST /session` 200 |
| Production verification workflow | **PASS** on `0af1693`, job `163922514272` (38s), **22/22** checks against the live Worker |
| Browser E2E | Pending at `0af1693`; passed before `f608867` except the strict-mode locator fixed there; extended `e2e/case-sharing.spec.ts` and new `e2e/trust-clinic.spec.ts` cover the new surfaces |
| Visual review shots | Pending at `0af1693`; passed at `79f2ea6` (job `163863427721`, 10m43s) |

History of the earlier D1 blocker: the Cloudflare API token originally lacked **Account → D1 → Edit**,
so `wrangler d1` calls failed with `Authentication error [code: 10000]`. The workflow was changed
to fail clearly before uploading and never remove the D1 binding, and the deploy step now polls
`/health` for `ai:true`, `gateway:true`, `db:true` before requiring `POST /session` 200. After the
permission was added, the deploy and live verification passed as recorded above.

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
  alongside existing consent/share/revoke/delete flows; extended for case export and
  account export/delete.
- `e2e/trust-clinic.spec.ts` — trust center, clinic portal and pre-session matching routes.
- `worker/booking.test.ts` — adds status lookup: matching mobile 200 with only public fields,
  wrong/unknown reference 404, missing fields 422, confirmed status reflected after PATCH,
  database-missing 503.
- `src/api/bookingTransport.test.ts` and `src/utils/bookingCalendar.test.ts` — status lookup
  transport contract and calendar `.ics` generation (no contact details, safe unknown date).

These tests prove the Worker SQL/route/browser contract; live production is verified separately
in section 5.

---

## 5. Live production checks (actual HTTP responses)

Verified against the live Worker `https://ravanplus-chat.hrshahravi.workers.dev` by the
production verification workflow at `0af1693` (job `163922514272`, run `52945667387`, 22/22):

`GET /health`:

```json
{"ok":true,"ai":true,"gateway":true,"provider":"petros","model":"petros-auto","baseUrl":"https://aipetros.xyz/v1","keyRequired":false,"keyConfigured":false,"rooms":8,"thinking":"off","db":true,"google":false,"booking":false,"clinic":false}
```

`GET /health?deep=1` reports `upstream.ok:true` (`aipetros`, 1.0.0) and
`models.configuredAvailable:true`; `GET /models` returns `["petros-auto"]`.

Live persistence flow (all HTTP 200, against the production D1 database):

| Step | Result |
| --- | --- |
| `POST /session` | 200, anonymous session cookie issued |
| profile save/read (`PATCH`/`GET /me/profile`) | 200/200, nickname persisted |
| conversation save (`POST /chat`, `individual-therapy`) | 200, conversation id `conv_6fa7ec3a-…` returned |
| conversation recovery (`GET /me/conversations` + messages) | 200/200, listed and messages recovered |
| case summary via Petros (`POST /me/case/summary`) | 200, record id `case_a9bfdda7-…` |
| consent share to `hatami` (`POST /me/shares`) | 200, share id `share_fb660109-…` |
| revoke share (`DELETE /me/shares/:id`) | 200 |
| account export (`GET /me/export`) | 200 |
| account deletion cleanup (`DELETE /me/account`) | 200 |

Noor identity, SSE streaming (`has delta=true`, `[DONE]`) and all eight rooms were also verified
in the same run:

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

A note on the earlier verification failure at `b17096d`: the script sent a `cf-connecting-ip`
header on one request, which Cloudflare's edge answered with HTML 403 before the Worker ran;
the header was removed in `0af1693` and the run passed 22/22.

Petros AI connectivity remains active (`ai:true`, `gateway:true`, `provider:"petros"`,
`model:"petros-auto"`); Noor identity, rooms, 3D graphics, voice and Petros configuration were
not changed in this work.

---

## 6. Acceptance criteria status

| Criterion | Status | Evidence |
| --- | --- | --- |
| Production reports `ai:true` | PASS (live) | `/health` |
| Production reports `gateway:true` | PASS (live) | `/health` |
| Production reports `provider:"petros"` | PASS (live) | `/health` |
| Production reports `model:"petros-auto"` | PASS (live) | `/health` |
| Production reports `db:true` | PASS (live) | `/health` at `b17096d` and `0af1693` |
| `POST /session` returns HTTP 200 | PASS (live) | verify job `163922514272` |
| User profile persists | PASS (live) | profile save/read 200 + E2E |
| Conversations survive refresh and session recovery | PASS (live) | save/recovery 200 + E2E |
| Case summaries generated and saved | PASS (live) | Petros summary 200, record persisted |
| Therapist sharing only with consent | PASS (live) | consent share/revoke 200; guardian/expiry/isolation unit tests |
| All eight rooms continue working | PASS (live) | 8/8 HTTP 200 `answer` with room echo and `petros-auto` |
| Account export and deletion | PASS (live) | export 200, delete 200; deletion cleanup verified |
| Clinic booking (status lookup, calendar export) | CODE READY, live 503 | `booking:false, clinic:false` until `CLINIC_CONTACT_KEY`/`CLINIC_API_TOKEN` are set |

---

## 7. Unresolved blockers and owner action

1. **Clinic booking secrets are absent (`CLINIC_CONTACT_KEY`, `CLINIC_API_TOKEN`).**
   - `/health` reports `booking:false, clinic:false`; `POST /api/requests`,
     `POST /api/requests/status`, the clinic list and contact endpoints return 503.
   - Code and tests are in place (sealed contact, status lookup by reference + mobile,
     calendar `.ics` export). Set the two Cloudflare Worker Secrets and redeploy.
2. **Therapist portal access codes** require the **`THERAPIST_ACCESS_CODE`** repository secret
   and the *Provision therapist access code* workflow. Sharing to any listed colleague works
   from the seeded directory; portal sign-in needs a provisioned code.
3. **Payment/refund and video-call integration** are not implemented; they need an external
   provider and credentials chosen by the owner.
4. **Clinical sign-off** of the Persian governance rules (including the narrowed withdrawal
   phrase rule) remains a human review task.
5. Never paste secrets into chat, a commit, a log or an issue.
