# RavanPlus Central AI Gateway — Petros AI API

**Permanent architecture rule:** every AI capability in RavanPlus goes through one
service. No module connects to an AI provider on its own, and no provider key ever
reaches the browser, a prompt, a log line, a test fixture or a commit.

| Setting | Value |
| --- | --- |
| Provider | Petros AI API |
| Base URL | `https://aipetros.xyz/v1` |
| Endpoint | `POST https://aipetros.xyz/v1/chat/completions` |
| Model discovery | `GET https://aipetros.xyz/v1/models` |
| Health monitoring | `GET https://aipetros.xyz/health` |
| Default model | `petros-auto` |
| Protocol | OpenAI-compatible Chat Completions (JSON and SSE streaming) |
| Key | Optional. The hosted gateway is open by default; an optional `PETROS_API_KEY` backend secret, sent only as `Authorization: Bearer …` in strict-mode deployments |
| Backend overrides | `PETROS_MODEL` (default model), `PETROS_BASE_URL` (optional https origin, e.g. the documented alternative `https://aigameria.com/v1`) |
| Alternative documented host | `https://aigameria.com/v1` |

```bash
curl https://aipetros.xyz/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"petros-auto","messages":[{"role":"user","content":"سلام"}]}'
```

The hosted gateway was checked with real requests during the migration: `GET /health`
returned `{"status":"ok","service":"aipetros","version":"1.0.0",…}`, `GET /v1/models`
returned `petros-auto`, and `POST /v1/chat/completions` returned real Persian and
English answers both non-streaming and as SSE. No provider key is needed for the
hosted public gateway.

## Scope

Every AI feature calls `server/aiGateway.ts`:

- the main companion chat (`POST /chat`, JSON and SSE streaming);
- Noor, the shared female psychological companion, in the general chat and all eight
  specialty clinic rooms (the same identity, room prompts and clinical protocols);
- the 3D consultation page (`ConsultationPage`) and the hologram/voice companion
  (`CompanionChatPage`) — both share the same `/chat` path and Noor identity;
- the Academy's educational companion (`surface: "academy"` with its seven modes,
  routed through the same Worker `/chat` and Petros gateway; the local rule answer
  is only a labelled offline fallback and crisis path);
- psychological assessment/case-summary interpretation (`POST /me/case/summary`);
- the Node reference service (`POST /api/companion`) and the evaluation scripts;
- any future smart assistant, therapy tool or Academy feature.

The browser only knows the public Worker address (`VITE_CHAT_API_URL`); it never
holds a provider key and never calls Petros directly.

## How requests flow

```
browser  ──POST /chat (JSON or stream:true SSE)──▶  Cloudflare Worker (worker/index.ts)
                                                       │ crisis → identity → injection →
                                                       │ governance → redaction → Petros gateway
                                                       ▼
                                               server/aiGateway.ts
                                                       │ POST https://aipetros.xyz/v1/chat/completions
                                                       │ optional Authorization: Bearer $PETROS_API_KEY
                                                       ▼
                                             Petros AI API (model: petros-auto)
```

The Gateway is a single central client. No frontend component talks to any AI
provider directly.

## What the gateway module guarantees

- **One endpoint.** `gatewayEndpoint()` always builds `${baseUrl}/chat/completions`;
  `gatewayModelsEndpoint()` builds `${baseUrl}/models`; `gatewayHealthEndpoint()`
  builds `<origin>/health`. Any configured base URL must be https.
- **Configurable model, discovered not assumed.** The default is `petros-auto`;
  `PETROS_MODEL` (Worker `[vars]` in `wrangler.toml` or environment) switches it
  without code. `GET /v1/models` is used by the Worker `/models` route and the
  deep `/health?deep=1` check to verify the configured model is actually advertised.
- **Noor identity is protected locally.** Petros's public guard answers identity
  questions with its own name `aipetros`; RavanPlus intercepts who-are-you/name
  questions before the gateway in both languages and answers as **نور / Noor**, the
  one shared AI psychological companion, in every room. No separate personalities
  exist per room; rooms only add contextual system prompts.
- **History and prompts preserved.** The caller passes the Noor system prompt, room
  prompt/protocol, stage instruction and the last six turns of that room; the
  gateway transports them unchanged. Rooms never share one another's history.
- **Persian and UTF-8.** Request bodies are `charset=utf-8`; streaming decodes
  chunks with a streaming `TextDecoder`, so a Persian character split across
  packets stays intact.
- **Streaming and JSON.** `chatCompletion()` returns a JSON completion;
  `streamChatCompletion()` requests `stream: true` and parses SSE. The Worker
  accepts `POST /chat` (with optional `stream: true`, keeping the existing JSON
  contract for old clients) and `POST /chat/stream`. The browser client streams
  deltas into the UI and accepts non-streaming JSON too.
- **Cancellation.** The browser aborts an in-flight request on Stop, reset or
  unmount; the Worker passes client disconnect through an `AbortController` to the
  Petros fetch.
- **Failure policy.** Network errors and 5xx are retried once (bounded, at most
  two attempts); 401/403/4xx are not retried; 429 returns the server's
  `Retry-After` in milliseconds; every call has a timeout (default 20 s, 25 s on
  the Worker) and never throws. A provider failure answers `unavailable`/503 and
  the UI shows an honest error (or labelled local fallback in Academy), never an
  invented model answer.
- **Usage and diagnostics.** Token usage is read when Petros reports it, as
  numbers only. Diagnostics name response fields, never message content, and never
  include a key or a response body that could carry it.
- **Minimum data.** `redactForModel` removes phone numbers, e-mail addresses,
  links and booking references before anything is sent. Crisis and governance
  replies are answered before any model call. The Worker does not log message content.
- **Persistence stays with RavanPlus.** Petros is not treated as conversation
  storage. Anonymous sessions, conversations, messages, case summaries and
  therapist shares live in RavanPlus's Worker/D1 schema; when D1 is unbound the
  endpoints say 503 and the UI does not pretend to have saved.

## Voice and multimodal note

RavanPlus voice stays on the browser's own `SpeechRecognition` and
`SpeechSynthesis` (`src/voice/useSpeechVoice.ts`); nothing spoken is uploaded and it
continues to work when the AI gateway is unavailable. Petros documents OpenAI-style
media content parts (`image_url`, `video_url`, `input_audio` passed through to
providers); `input_audio` is not speech recognition and there is no documented TTS
endpoint, so voice was not moved to the gateway. The gateway transport passes
content parts through unchanged should a future media UI need them. Text and
speech remain independent: a gateway failure shows an error answer while the
microphone/speaker controls still work.

## Where the key lives

Petros is open by default; **no API key is required** for the hosted gateway.

1. **Cloudflare Worker:** optionally add `PETROS_API_KEY` as a Cloudflare Worker
   Secret (Workers & Pages → ravanplus-chat → Settings → Variables and Secrets →
   Type Secret) only if the gateway is configured in strict mode. The Worker deploy
   workflow also mirrors an optional GitHub repository secret of the same name.
   Never write the key into a file, a prompt, a log line or a commit.
2. **Node reference service / evaluation:** optionally export `PETROS_API_KEY`
   (and `PETROS_MODEL`) for direct gateway calls. The evaluation workflow goes
   through the deployed Worker `/chat`, so no local copy is needed.

Check the deployed Worker:

- `GET https://ravanplus-chat.hrshahravi.workers.dev/health` →
  `{"ok":true,"ai":true,"gateway":true,"provider":"petros","model":"petros-auto",
  "baseUrl":"https://aipetros.xyz/v1","keyRequired":false,…}`
- `GET /health?deep=1` adds live checks of Petros `GET /health` and `GET /v1/models`
  (`upstream.ok`, `models.configuredAvailable`).
- `GET /models` returns the model ids discovered from Petros `/v1/models`.

## HTTP contracts

`POST /chat` (existing JSON contract unchanged; `stream: true` selects SSE):

```json
{ "message": "سلام", "lang": "fa", "room": "anxiety-stress", "history": [], "stream": false }
```

Answer: `{ "kind": "answer", "text": "…", "room": "anxiety-stress", "model": "petros-auto" }`,
or `kind` `crisis` / `identity` / `refused` / `screened` for fixed safety/identity
replies, or HTTP 503 with `{ "kind": "unavailable", "problem": "…" }` when the
gateway cannot answer. Optional `surface: "academy"` + `mode` uses the Academy
educational prompt; `surface` defaults to the companion.

`POST /chat/stream` (same request body; or `POST /chat` with `stream: true`) returns
`text/event-stream`:

- `{"type":"delta","text":"…"}` — one incremental piece of Persian text;
- `{"type":"message", …}` — a single complete reply (safety/identity reply);
- `{"type":"replace","kind":"answer","text":"…"}` — a diagnosis-like answer was
  replaced by the safety fallback;
- `{"type":"done","kind":"answer","text":"…","room":…,"model":"petros-auto","conversationId":"…"}`;
- `{"type":"error","kind":"unavailable","problem":"…"}` on failure;
- ends with `data: [DONE]`.

## Privacy

The Worker does not log message content. Only the redacted text, the module prompt
and the last six turns of that conversation are sent to Petros; the system prompt
never contains identifiers. Petros's own retention terms are not asserted here; the
app's guardrails — crisis escalation, no diagnosis, redaction, local Noor identity —
are enforced before any request leaves the Worker or before any answer reaches the UI.

## Migration record

- **Default gateway moved to Petros AI API** `https://aipetros.xyz/v1` (provider
  `petros`, env `PETROS_API_KEY` / `PETROS_BASE_URL` / `PETROS_MODEL`). The old
  `aigameria.com` host remains supported as the documented alternative base URL,
  and the old `AIGAMERIA_*` environment variables are no longer read.
- **Keyless mode** added: Petros is open by default, so missing key is valid and no
  Authorization header is sent unless `PETROS_API_KEY` is set. No secret is required
  to make `/chat` live.
- **Removed from the main execution path earlier / kept out:** Cloudflare Workers AI
  (`env.AI`, `@cf/`), Google Gemini (`GEMINI_API_KEY`, `generativelanguage.googleapis.com`),
  GroqCloud (`GROQ_API_KEY`, `api.groq.com`), and old provider-selection policy.
  No duplicated AI client remains: every path imports `server/aiGateway.ts`.
- **Added:** `GET /models` (Petros `/v1/models` discovery), `GET /health?deep=1`
  (Petros `/health` + models availability), browser SSE streaming with cancellation,
  local Noor identity guard against the gateway's `aipetros` identity guard, and
  Academy educational companion routed through the same Worker/Petros gateway.
- See `.env.example` for the remaining settings.
