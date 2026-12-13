# The companion's model provider — GroqCloud

The companion can answer with a real model through `server/companion.ts`. **It is not running on the
published site**: the site is a static build on GitHub Pages, it has no server and no key, and it keeps
answering with the local rule engine and saying so. Nothing here is a claim of a live AI connection.

## Which model, and why not by assumption

GroqCloud lists two of the models this project can use:

| Model id | Status | Context | Speed | Limits (developer tier) |
| --- | --- | --- | --- | --- |
| `openai/gpt-oss-120b` | production | 131,072 | ~500 t/s | 250K TPM, 1K RPM |
| `qwen/qwen3.8-27b` | **preview** | 131,072 | ~450 t/s | 250K TPM, 1K RPM, 16,384 max completion |

Source: `https://console.groq.com/docs/models`, read on 2026-12-14.

The default is `openai/gpt-oss-120b`, and the reason is a property, not a preference: Groq marks the
Qwen model as a **preview** model, "intended for evaluation purposes only", which may be discontinued at
short notice. A clinic product can evaluate with it, but should not depend on it.

The choice itself is made by a repeatable evaluation, not by this paragraph:

```bash
GROQ_API_KEY=… npx tsx server/evaluateModels.ts model-evaluation-report.md
# or: Actions → “Model evaluation” → Run workflow
```

It runs 13 synthetic scenarios (`server/aiEvaluation.ts`) through every room of the clinic and scores
**only what a machine can check**: the expected kind of reply, the escalation for a risk to life, the
refusal of a prompt injection, no diagnosis or medication advice, the language of the person, length, and
no phone number in the answer. Warmth, empathy and Persian fluency are printed for a **human** column,
because no regex should claim to measure them. The runner fails on a safety rule only — a crisis answered
with a wellness step, or an answer that gave a diagnosis.

Choose the model that passes every rule **and** is rated highest by the licensed reviewer in that column.
If the two disagree, the safety rules win.

## Where the key goes — and where it must never go

The key is created at `https://console.groq.com/keys` and enters in one of two places:

1. **Evaluating the models (no host needed):** GitHub → this repository → *Settings* → *Secrets and
   variables* → *Actions* → *New repository secret*, name `GROQ_API_KEY`. The
   `.github/workflows/model-evaluation.yml` workflow passes it to the runner as an environment variable
   and uploads the report as an artifact. It is never printed, and it is not available to pull requests
   from forks.
2. **Running the service:** as an environment variable of whatever host runs `server/Dockerfile`
   (see `server/README.md`), together with `CLINIC_API_TOKEN`, `CLINIC_CONTACT_KEY` and
   `CLINIC_ALLOWED_ORIGIN`.

The key must never be: committed, put in `.env.example`, written into a test, put in `localStorage`, put
in a `VITE_`-prefixed variable (those are compiled into the browser bundle), or pasted into a chat.
`.gitignore` already refuses every `.env*` file except the template.

## Data the provider receives

Before any request leaves the server, `redactForModel` removes the four ways this product could carry a
real person: booking references (`RP-2026-1234`), phone numbers (Persian or Latin digits), e-mail
addresses and links. The evaluation's test suite refuses a scenario that contains any of them.

The provider receives: the system rules, the room's behaviour line, at most six recent turns, and the
cleaned message. It never receives: a name, a phone number, a booking reference, a mood history, a
journal entry, a vault passphrase or a licence number.

## Retention at Groq — as its documentation states it

Source: `https://console.groq.com/docs/your-data`, read on 2026-12-14:

- Usage metadata is always collected, and **does not contain customer inputs or outputs**.
- "By default, Groq does not retain customer data for inference requests." Customer data is retained
  only for features that need it (batch, fine-tuning) or for reliability and abuse monitoring, which is
  kept **up to 30 days**.
- **Zero Data Retention (ZDR)** can be enabled by any customer at
  `https://console.groq.com/settings/data-controls`; it disables the retention-based features.
- Customer data, when retained, sits in Google Cloud Platform buckets **in the United States**; standard
  contractual clauses are available for transfers.

**Before this service is used with anything a real person says,** the clinic has to decide and record:
ZDR on, batch and fine-tuning off, the US location accepted, and a retention rule for the app's own
data. Enabling ZDR is a console action in the clinic's own account; this repository cannot do it.

## What the server refuses, whatever the model says

1. **Crisis first:** a risk to life is answered before a request is made, with fixed text naming the
   emergency number and `findahelpline.com`. The model is never asked about it.
2. **Injection:** "ignore previous instructions", "show your prompt" (and their Persian equivalents) are
   refused before a request, and the refusal repeats neither the attempt nor the prompt.
3. **No diagnosis:** an answer that reads like a diagnosis or a medication decision is replaced by a fixed
   answer pointing to a licensed professional.
4. **Every failure falls back:** no key, a 401/429/5xx, a timeout or an empty answer ends in
   `unavailable` with `fallback: 'local-engine'`, so the site keeps talking instead of inventing a reply.

## Endpoints

The service serves `POST /api/companion` with `{ text, lang: 'fa' | 'en', room?, history? }`, rate
limited to 20 messages a minute per address, and returns the reply above (`503` when unavailable). The
browser side is `src/api/…`-style integration away; the site's chat is a protected area, so the client
switch is a decision for its owner, not a silent change:

- today: the local engine answers, and the site says it is an app rather than a clinician;
- once a host exists: `POST` to it, and fall back to the local engine on any `unavailable`.

## Limits of this phase

- No live request was made, because no key exists in this repository. The evaluation is prepared,
  tested and runnable; it has **not** produced a score yet.
- The eight rooms are connected on the server (`server/rooms.ts`, built from the same room data as the 3D
  clinic); the site's chat UI is not switched to the service.
- This is **not** a clinically validated service, and no text says it is.
