# The clinic's booking service — prepared, and mirrored on the Worker

This folder is a real, tested booking service for the clinic side of RavanPlus. The
published site's booking flow now calls the same endpoints on the existing
Cloudflare Worker (`/api/requests`), which uses D1 and the Worker secrets below.
The Node service remains the host-independent reference implementation and is not
running itself.

## Why the Node service is not running

The public site is a static build on GitHub Pages: there is no server to receive a
request, and no clinic host, token, encryption key or database host has been
provided for this Node service. Those things are not code, and inventing them
would be worse than not having them.

The Worker route adds the same contract when `DB`, `CLINIC_CONTACT_KEY` and
`CLINIC_API_TOKEN` are configured. Without them `/api/requests` answers 503, and
the site's receipt says the request stayed local and did not reach the clinic.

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
- A model is **optional**: the Petros gateway is open by default, so `/api/companion` works
  without a key; a strict-mode deployment can set `PETROS_API_KEY`. `GET /health` reports
  `provider: "petros"` and the configured model without exposing any key.
- Every AI request goes through RavanPlus's Central AI Gateway (`server/aiGateway.ts`):
  Petros AI API `https://aipetros.xyz/v1/chat/completions`, default model `petros-auto`,
  overridable from backend settings with `PETROS_MODEL` / `PETROS_BASE_URL`. No other AI
  provider is called.
- `server/evaluateModels.ts` (`npm run eval:models`) runs synthetic scenarios through the gateway (or
  through the deployed Worker `/chat` with `EVAL_WORKER_URL`) and writes a report with a human rating
  column.
- The gateway rule, settings, HTTP contracts and where the key goes are in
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

`src/api/bookingTransport.ts` is the one place the browser talks to this service.
`deploy.yml` builds the site with `VITE_BOOKING_API_URL` pointing at the existing
Worker, and the receipt distinguishes “sent to clinic” from “stored here only”.
The local path is used only when no base URL is configured; a 503, timeout or
network error is reported as local-only and never as a delivered booking.

The Worker's booking endpoints are the same:
- `POST /api/requests` (visitor; needs `DB` and `CLINIC_CONTACT_KEY`)
- `GET /api/requests` (clinic bearer token; no name or phone number)
- `GET /api/requests/:reference/contact` (clinic bearer token)
- `PATCH /api/requests/:reference` (clinic bearer token)

## Missing, and needed from the clinic

1. **D1:Edit** on the Cloudflare API token, so the Worker can create `ravanplus-auth`,
   apply `worker/schema.sql` and bind `DB`. The workflow currently reports the exact
   Cloudflare error `Authentication error [code: 10000]` for `/d1/database`.
2. `CLINIC_API_TOKEN` (the clinic's own long random bearer token) and
   `CLINIC_CONTACT_KEY` (base64 of 32 random bytes) as GitHub repository secrets;
   the Worker deploy copies them to Worker secrets without printing them.
3. A retention rule: how long a confirmed or cancelled request is kept, and who may open a contact.
4. A written clinic procedure for answering a request, because the software cannot promise a time.
