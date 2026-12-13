# The clinic's booking service — prepared, not running

This folder is a real, tested booking service for the clinic side of RavanPlus. It is **not
deployed**, and nothing in the published site talks to it yet. It exists so that the missing piece is
a deployment decision rather than a rewrite.

## Why it is not running

The public site is a static build on GitHub Pages: there is no server to receive a request, and no
clinic token, encryption key or host has been provided. Those three things are not code, and inventing
them would be worse than not having them.

## What it does

| Endpoint | Who may call it | What it does |
|---|---|---|
| `POST /api/requests` | the visitor's browser, no token | validates one request, seals the name and mobile number, stores it as `pending-confirmation`, returns its reference |
| `GET /api/requests` | the clinic, bearer token | the list, **without any name or phone number** |
| `GET /api/requests/:reference/contact` | the clinic, bearer token | opens one request's contact details, and only that one |
| `PATCH /api/requests/:reference` | the clinic, bearer token | moves the status between `pending-confirmation`, `confirmed` and `cancelled` |

Rules the code enforces, each covered by `server/booking.test.ts`:

- A request is never an appointment. Only the clinic moves it out of `pending-confirmation`.
- The visitor's name and mobile number are sealed with AES-GCM under a key that exists only in the
  server environment, with the reference as authenticated data — a sealed blob cannot be moved to
  another request, and a wrong key fails instead of returning somebody else's details.
- The list handed to the clinic does not contain them; one contact is opened at a time.
- A validation error never repeats the value that failed.
- Submission is rate limited per address (5 in 10 minutes), reads too (120 in a minute), and the body
  is capped at 8 KB.
- The clinic token is compared in constant time.
- No request detail is ever written to a log.

## The companion, in the same service

`POST /api/companion` takes `{ text, lang: 'fa' | 'en', room?, history? }` and answers with the shape
`{ kind: 'crisis' | 'answer' | 'refused' | 'unavailable', … }`. It is rate limited to 20 messages a
minute per address, and returns `503` when the model is unavailable so the site can fall back to its
local engine instead of inventing an answer.

- `room` is one of the clinic's eight room ids (`server/rooms.ts`), each with its own behaviour line
  taken from the same room data as the 3D clinic. An unknown room falls back to the general companion.
- A model is **optional**: without `GROQ_API_KEY` the endpoint answers `503` and the site keeps its
  local engine. `GET /health` never needs a model.
- `server/evaluateModels.ts` (`npm run eval:models`) compares `openai/gpt-oss-120b` with
  `qwen/qwen3.8-27b` on synthetic scenarios and writes a report with a human rating column.
- Retention, the model choice, the redaction rules and where the key goes are in
  `docs/ai-provider-setup.md`.

## Running it

```bash
export CLINIC_API_TOKEN="$(openssl rand -base64 32)"
export CLINIC_CONTACT_KEY="$(openssl rand -base64 32)"   # exactly 32 bytes
export CLINIC_ALLOWED_ORIGIN="https://hrshahravi.github.io"
npm run serve:clinic
```

It refuses to start when any of the three is missing or malformed, and says which one.

Tests: `npm test` (the suite includes `server/booking.test.ts`).

## Deploying it

`server/Dockerfile` builds the service on its own. Deploy that folder to any container host the
clinic chooses (Cloud Run, Fly, a clinic server), then set the three secrets there.

**A Dockerfile is deliberately not added at the top level of this repository.** A root Dockerfile
would change how the repository itself is published here (from a static site to a server app) and
would take the GitHub Pages site down with it. The service lives beside the site, not in place of it.

## Connecting the site to it

`src/api/bookingTransport.ts` is the one place the browser talks to this service. It stays on the
local path (`localStorage`, labelled “awaiting clinic confirmation”) until a base URL is configured,
so the current behaviour is unchanged and no request is silently lost.

To connect it: publish the service, set its base URL in the site's build (`VITE_API_BASE_URL`), and
pass it to `deliverRequest`. Until then every request stays in the visitor's own browser and says so.

## Missing, and needed from the clinic

1. A host for this service and its address.
2. `CLINIC_API_TOKEN` (a long random value), `CLINIC_CONTACT_KEY` (32 bytes, base64), and the
   allowed origin.
3. A real database if the clinic wants records to survive a restart: the current store is in memory.
   The `BookingStore` interface in `server/booking.ts` is what any database has to satisfy.
4. A retention rule: how long a confirmed or cancelled request is kept, and who may open a contact.
5. A written clinic procedure for answering a request, because the software cannot promise a time.
