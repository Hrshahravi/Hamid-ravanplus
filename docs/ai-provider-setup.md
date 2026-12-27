# RavanPlus Central AI Gateway

**Permanent architecture rule:** every AI capability in RavanPlus goes through one
service. No module connects to an AI provider on its own, and no provider key ever
reaches the browser, a prompt, a log line, a test fixture or a commit.

| Setting | Value |
| --- | --- |
| Base URL | `https://aigameria.com/v1` |
| Endpoint | `POST https://aigameria.com/v1/chat/completions` |
| Default model | `petros-auto` |
| Protocol | OpenAI-compatible Chat Completions |
| Key | `AIGAMERIA_API_KEY`, backend secret only, sent as `Authorization: Bearer …` |
| Backend overrides | `AIGAMERIA_MODEL` (default model), `AIGAMERIA_BASE_URL` (optional https origin) |

```bash
curl https://aigameria.com/v1/chat/completions \
  -H "Authorization: Bearer ${AIGAMERIA_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"model":"petros-auto","messages":[{"role":"user","content":"سلام"}]}'
```

The gateway itself was checked without a key on this repository: it answered
HTTP 401 with an OpenAI-style `invalid_api_key` body, so the endpoint is live. A
successful real Persian answer needs `AIGAMERIA_API_KEY` configured (see below);
without it the Worker answers `503` and the site falls back to its local engine
instead of inventing an answer.

## Scope

Every AI feature must call `server/aiGateway.ts`:

- psychological consultations and the companion chat (`POST /chat`);
- the 3D Noor assistant's text and voice conversations (both end at the same
  companion endpoint);
- psychological assessment and case-summary analysis (`POST /me/case/summary`);
- all eight specialty clinic rooms (their prompts and history are unchanged);
- smart assistants, therapy tools, Academy and future AI features.

This is the rule for future work: add a prompt and call the gateway. Do not add a
second provider, a second key, or a direct provider endpoint in frontend code.

## How requests flow

```
browser  ──POST /chat or /chat/stream──▶  Cloudflare Worker (worker/index.ts)
                                              │  crisis → injection → governance → redaction
                                              ▼
                                      server/aiGateway.ts
                                              │  POST https://aigameria.com/v1/chat/completions
                                              │  Authorization: Bearer $AIGAMERIA_API_KEY
                                              ▼
                                        Central AI Gateway (model: petros-auto)
```

The Node reference service (`server/index.ts`, `POST /api/companion`) and the
evaluation scripts use the same `readGatewayConfig` / `chatCompletion` functions.
The browser only knows the public Worker address (`VITE_CHAT_API_URL`); it never
holds the gateway key.

## What the gateway module guarantees

- **One endpoint.** `gatewayEndpoint()` always builds
  `${baseUrl}/chat/completions`; any other base URL must be https.
- **Configurable model.** The default is `petros-auto`; changing
  `AIGAMERIA_MODEL` in the backend (for the Worker: `[vars]` in `wrangler.toml`
  or a Worker variable) switches it for every request without a code change.
- **History and prompts preserved.** The caller passes the module's system prompt,
  room prompt, stage instruction and last six turns; the gateway transports them
  unchanged.
- **Persian and UTF-8.** Request bodies are `charset=utf-8`; streaming decodes
  chunks with a streaming `TextDecoder`, so a Persian character split across
  packets stays intact.
- **Streaming and JSON.** `chatCompletion()` returns a JSON completion;
  `streamChatCompletion()` requests `stream: true` and parses SSE. Both fall back
  to the local engine on failure.
- **Failure policy.** Network errors and 5xx are retried once (bounded, at most
  two attempts); 401/403/4xx are not retried; 429 returns the server's
  `Retry-After` in milliseconds; every call has a timeout (default 20 s, 25 s on
  the Worker) and never throws.
- **Usage and diagnostics.** Token usage is read when the gateway reports it, as
  numbers only. Diagnostics name response fields, never message content, and
  never include the key or a response body that could carry it.
- **Minimum data.** `redactForModel` removes phone numbers, e-mail addresses,
  links and booking references before anything is sent. Crisis and governance
  replies are answered before any model call.

## Where the key lives

The key is `AIGAMERIA_API_KEY`:

1. **Cloudflare Worker (the live site):** add it as a **Cloudflare Worker Secret**
   on the production Worker `ravanplus-chat` (the default/top-level environment):
   Cloudflare dashboard → **Workers & Pages → ravanplus-chat → Settings →
   Variables and Secrets → Add → Type: Secret**, variable name
   `AIGAMERIA_API_KEY`. It is never printed or committed. The *Worker deploy*
   workflow also mirrors a GitHub repository secret of the same name if one
   exists, but a Secret configured directly in Cloudflare is sufficient and is
   preserved across deployments. After adding it, rerun *Worker deploy* and
   require `GET /health` to report `ai:true` and `gateway:true` before calling
   the integration successful. Exact steps and current state: `docs/owner-actions.md`.
2. **Node reference service / evaluation:** export `AIGAMERIA_API_KEY` (and
   optionally `AIGAMERIA_MODEL`) in the service environment when running
   against the gateway directly. The *Model evaluation* workflow evaluates
   through the deployed Worker `/chat` endpoint (`EVAL_WORKER_URL`), so it uses
   the Cloudflare Secret and does not need a second copy of the key in GitHub.

Check the deployed Worker: `GET https://ravanplus-chat.hrshahravi.workers.dev/health`
returns `{"ok":true,"ai":true,"gateway":true,"provider":"aigameria","model":"petros-auto",…}`.
When `ai` or `gateway` is `false`, the secret is not active on `ravanplus-chat`.

## HTTP contracts

`POST /chat` (unchanged):

```json
{ "message": "سلام", "lang": "fa", "room": "anxiety-stress", "history": [] }
```

Answer: `{ "kind": "answer", "text": "…", "room": "anxiety-stress", "model": "petros-auto" }`,
or `kind` `crisis` / `refused` / `screened` for safety replies, or HTTP 503 with
`{ "kind": "unavailable", "problem": "…" }` when the gateway cannot answer. The
existing frontend calls this route and is unchanged.

`POST /chat/stream` (new, same request body) returns `text/event-stream`:

- `{"type":"delta","text":"…"}` — one incremental piece of Persian text;
- `{"type":"message", …}` — a single complete reply (safety reply);
- `{"type":"replace","kind":"answer","text":"…"}` — a diagnosis-like answer was
  replaced by the safety fallback;
- `{"type":"done","kind":"answer","text":"…","room":…,"model":"petros-auto","conversationId":"…"}`;
- `{"type":"error","kind":"unavailable","problem":"…"}` on failure;
- ends with `data: [DONE]`.

## Privacy

The Worker does not log message content. Only the redacted text, the module
prompt and the last six turns of that conversation are sent to the gateway; the
system prompt never contains identifiers. No conversation, name, phone number or
booking reference is stored by the gateway module. The full retention terms of
the gateway operator are not asserted here; the app's own guardrails — crisis
escalation, no diagnosis, redaction — are enforced before any request leaves the
Worker.

## Migration record

Removed from the main execution path:

- Cloudflare Workers AI (`[ai]` binding, `env.AI`, `/ai/run`, model catalogue
  probing, neuron pricing estimates);
- Google Gemini (`GEMINI_API_KEY`, `generativelanguage.googleapis.com`,
  `gemini-2.5-flash`, `providerPolicy` age/unpaid policy);
- GroqCloud (`GROQ_API_KEY`, `api.groq.com`, `openai/gpt-oss-120b`,
  `qwen/qwen3.8-27b`);
- `MODEL_PROVIDER`, `CLOUDFLARE_MODEL`, `CHAT_MODEL` and the old
  `cloudflare-check` / `gemini-models` workflows and model-list script.

Everything now uses `server/aiGateway.ts` with `AIGAMERIA_API_KEY` and the
default `petros-auto`. See `.env.example` for the remaining settings.
