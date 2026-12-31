# Noor master mission report

Date: 2026-12-31
Repository: `Hamid-ravanplus` (branch `main`)
Scope: Noor as one persistent, realistic Persian-speaking AI psychological assistant across the
eight clinic rooms, text, voice and consultation, with central specialty intelligence.

This report records only what was built and verified in this repository. It does not claim a
feature that has not passed its tests, and it names the limitations that remain.

---

## 1. Architecture audit (existing system, before this work)

| Area | Existing implementation (reused, not rebuilt) | Gap found |
| --- | --- | --- |
| Noor identity | Single `noorIdentity(lang)` in `server/companion.ts`; local before gateway; Persian and English; never `aipetros` | None for identity; kept as the one Noor |
| Chat / streaming | Cloudflare Worker `POST /chat`, `/chat/stream` JSON + SSE; same `buildMessages`; cancellation, 25 s timeout, fallback 503 | Prompt was room-protocol based only; no specialty router, knowledge retrieval, session memory or age-aware guards |
| Rooms | 8 clinic rooms in `src/three/rooms/roomsData.ts`; `server/rooms.ts` behaviour lines; `server/protocols.ts` one clinical conversation protocol per room | Children, adolescents, adult grief, child grief, anxiety and trauma shared rooms; no dedicated sub-specialty routing |
| Petros AI | `server/aiGateway.ts`: `https://aipetros.xyz/v1`, `petros-auto`, optional key, SSE, retries, `/models`, `/health`, usage extraction | No STT/TTS endpoint documented; media parts are model inputs, not speech synthesis. Verified from docs and live `/health?deep=1` and `/models` (1 model: `petros-auto`) |
| Voice | `src/voice/useSpeechVoice.ts`, `persianVoice.ts`, `avatarVisemes.ts`, `AvatarExpression` (new): browser `SpeechRecognition` (fa-IR) + `SpeechSynthesis`; interrupt, cancel, mic, stop, fallback, voice picker | Long answers could be cut by engines; no automatic re-listening; viseme fallback was fixed-rate |
| Avatar | Rocketbox `Business_Female_01` lite/HD GLB with 52 ARKit blendshapes + 5 Persian visemes; real blink, gaze, brows, jaw, lips, expressions in `ConsultantAvatar.tsx`; `DoctorHologram.tsx` and `ConsultationPage.tsx` use the same rig | Expressions were state-only (idle/listening/thinking/speaking), not conversation-aware |
| Persistence | Anonymous-first accounts, D1 conversations, profile, case summaries with user statements kept apart from AI interpretation, consent shares, export/delete (`worker/index.ts`, `server/caseRecord.ts`) | Summary prompt lacked structured handoff sections; was extended |
| Safety | Life-risk, prompt-injection, medical/safeguarding/violence/withdrawal/coercion screens before the model; diagnosis-like answer filter; PII redaction | No explicit diagnosis/medication request guard, no child/adolescent-specific prompt guard |
| Performance | Lite-then-HD avatar loading, morph target pruning, FPS-adaptive pixel ratio, reduced-motion fallback, measured performance workflow | Kept untouched; new facial targets use the existing blendshapes (no extra geometry/texture cost) |

---

## 2. Implemented functionality

### 2.1 Central clinical intelligence (commit `e3cca26`)

- `server/specialties.ts`: **one Noor, eight specialty configurations**:
  adult individual, child, adolescent, adult grief, child and adolescent grief, anxiety and stress,
  trauma, couples and family. Each profile carries its scope, evidence-informed approaches,
  focused assessment domains, interview structure, allowed interventions, safety lines, referral
  criteria and knowledge ids in Persian and English. Profiles differ materially in assessment
  questions, formulation and recommendations, not only wording.
- **Specialty router**: the room chooses the default specialty (`individual-therapy`,
  `clinical-psychology`, `addiction` → adult individual; `child-adolescent` → child;
  `couples-family` → couples; `anxiety-stress` and calming `sex-therapy` → anxiety/stress;
  `trauma-grief` → adult grief), and clear content cues (stated age, loss, trauma, anxiety,
  relationship, child/adolescent) select a matching sub-specialty such as child grief in the child
  room. Unknown rooms never open an invented specialty.
- `server/knowledgeBase.ts`: versioned (`2026.12.1`) curated knowledge base with real metadata
  (DSM-5-TR 2022, ICD-11 2022, WHO mhGAP 2.0 2016, NICE CG113 2011, CG159 2013, NG116 2018,
  NG222 2022, NG134 2019, NG26 2015), official URLs, kind (guideline/reference/manual), key points
  and keywords. Retrieval is strictly scoped to the active specialty and returns at most two
  sources, with a prompt instruction to name only the given metadata and invent no citation.
- `server/sessionState.ts`: reads only the current conversation; extracts stated age and age
  group, already-raised themes and the assistant's recent questions; adds a bounded memory line so
  Noor does not re-ask answered questions and asks one useful question at a time.
- `server/clinicalSafety.ts`: flags diagnosis requests, medication questions, child and adolescent
  context and adds the matching guard lines to the prompt (educational possibilities only, no dose
  change advice, child safeguarding first). Fixed crisis/emergency/safeguarding/violence/
  withdrawal/coercion responses remain controlled before the model in `companion.ts` and
  `governance.ts`.
- `server/companion.ts`: `buildMessages` now composes: identity and rules → room behaviour and
  protocol → active specialty profile and reasoning process → scoped knowledge → conversation
  memory → age-aware safety guards → conversation stage → active language. Both the Worker JSON
  and SSE paths, and the Node companion, call the same `buildMessages`, so text and voice use the
  same clinical engine and the same `petros-auto` gateway.

### 2.2 Conversation-aware facial animation (commit `b61ee38`)

- `src/voice/avatarExpression.ts`: seven subtle expressions (`neutral`, `empathetic`, `calm`,
  `focused`, `warm`, `serious`, `attentive`) as bounded targets (smile, inner/outer brow, brow
  down, cheek squint, eye widen, lip press, small head tilt). The current turn's answer and room
  choose the expression: grief → empathetic, trauma/abuse → serious, an exercise → focused,
  anxiety/calming → calm, progress/gratitude → a quiet smile; listening is always attentive,
  thinking focused.
- `src/three/consult/ConsultantAvatar.tsx` and `src/three/doctor/DoctorHologram.tsx`:
  `expression` prop drives the existing Rocketbox ARKit blendshapes (no new geometry or texture
  cost); the same expression map is used by the chat page and consultation page, so Noor's face
  is one face everywhere. `data-expression` is exposed for automated checks.
- `src/voice/avatarVisemes.ts`: weighted fallback viseme clock (longer holds on open vowels,
  faster consonants, real closures at spaces and punctuation) and boundary coarticulation
  (`visemeForBoundary`) replacing single-character snapping; still deterministic from the
  answer's own letters. Existing `visemeAt` / `visemeAtElapsed` remain for compatibility.

### 2.3 Persian voice conversation (commit `e3cca26` + `fcf1cff`)

- Long answers are split into calm sentence-sized pieces by `splitForSpeech` (pure, tested; pieces
  rejoin to the same text) and spoken sequentially with the chosen Persian voice, so a browser
  engine does not silently cut a long answer off. Interruption, cancellation, room change and
  answer completion all increment the speech token and clear the pending end callback.
- Opt-in **auto-listen**: `voice-hands-free` on the chat page and `consult-hands-free` on the
  consultation page open the microphone again only after the whole answer has been spoken,
  never on stop/cancel, and only while read-aloud is on and speech recognition is supported.
  Manual mic, mute, end and text fallback are unchanged.
- Streaming transcription (interim), fa-IR recognition, voice picker with preview and stored
  choice, and text/voice sharing one clinical engine (`/chat`) remain as before.

### 2.4 Session memory and therapist handoff (commit `fcf1cff`)

- `server/caseRecord.ts` summary prompt now requests structured, clearly separated sections:
  main concerns; reported difficulties/symptoms in the visitor's words; interventions or
  exercises discussed if mentioned; progress or change if mentioned; unresolved concerns and
  topics for a professional. User statements remain verbatim and separate from the labelled AI
  interpretation; nothing is invented; the existing consent/guardian/revoke share flow is
  unchanged.

---

## 3. Automated tests added

Included in `npm test` (342 tests before, plus the new suites) and run by the `build` workflow:

- `server/clinicalIntelligence.test.ts`
  - eight specialty configurations, distinct assessment content, every clinic room covered by a
    default specialty, no unknown room mapped;
  - Persian/English age extraction;
  - **Scenario A** adult grief: adult-grief profile selected, guilt and supports assessed, no child
    or anxiety material;
  - **Scenario B** child attention concern: child profile, developmental history, no label, child
    safety guard;
  - **Scenario C** eight-year-old who lost his mother: dedicated child-grief sub-specialty,
    developmental understanding of death, caregiver support, separation anxiety;
  - **Scenario D** anxiety leaving home: anxiety/stress profile, triggers, avoidance, physical
    symptoms, functional impact;
  - adolescent, trauma, couples, calming room and general-prompt checks;
  - mocked Petros call proves the request goes to `petros-auto` with the specialty and knowledge
    prompt and produces an answer through the same path;
  - knowledge metadata validity, official https sources only, scoped retrieval (never cross-
    specialty), no knowledge for the general room;
  - session memory: no re-asking age, keeps known themes and previous questions, blank history
    adds nothing;
  - safety flags: diagnosis request, medication question, child context, plain adult message adds
    no guard.
- `src/voice/avatarExpression.test.ts`: state, content and room expressions, subtle bounded
  targets, distinct profiles, fallback to neutral.
- `src/voice/avatarVisemes.test.ts` additions: weighted clock closures and bounds, boundary
  coarticulation allowed shapes.
- `src/voice/persianVoice.test.ts` additions: long-answer splitting keeps every word, bounded
  pieces, no empty chunk.

Existing suites (rooms, protocols, governance, companion, Worker chat/account/booking, persistence
E2E) remain green on the final commit.

---

## 4. Verification and deployment

| Check | Result |
| --- | --- |
| `build` workflow (tsc + full unit suite + Vite build) | PASS on `b61ee38` (job `163953640758`) and on `e557199` (job `163956230964`, 33 s) |
| Avatar shots | PASS on `b61ee38` (job `163953640637`) |
| Avatar performance measure | PASS on `b61ee38` (job `163953640718`) |
| Worker deploy (`ravanplus-chat`) | PASS on `e557199` (job `163956231230`, 41 s); live `/health` reports `ai:true, gateway:true, provider:"petros", model:"petros-auto", rooms:8, db:true` |
| GitHub Pages deploy | PASS on `e557199` (job `163956536633`) |
| Production verify (live 8 rooms, SSE, persistence) | Last full run `0af1693` job `163922514272` 22/22 |
| Playwright E2E | Runs on each push; previous full run passed after the locator fix. New UI controls are additive (`voice-hands-free`, `consult-hands-free`, `data-expression`) |
| Live spot check after deploy (`e557199`) | `POST /chat` identity 200 `kind:identity`; Scenario A (adult grief, `trauma-grief`) 200 `kind:answer` `model:petros-auto`, asks about guilt and support; Scenario C (child grief, `child-adolescent`) 200 `kind:answer` `model:petros-auto`, developmentally sensitive, asks about onset and sleep behaviour without labels. Both model calls were slow (~25–45 s) and at check time `/health?deep=1` reported the Petros health/discovery endpoints unreachable while chat completions still answered; that monitor is external and does not change the Worker chat path |

Production constraints (no root Dockerfile, no new dependencies, Petros `petros-auto`, no API key
in the browser, existing D1 schema) were preserved. No secret was added. The slow gateway
responses and failing deep-health probe were observed only from this session's network; they are
reported here rather than hidden and should be re-checked on the Petros side.

---

## 5. Known limitations (stated honestly)

1. **No physical-device testing was possible from this session.** Browser speech recognition and
   speech synthesis compatibility on Android Chrome, desktop Chrome and Safari, real microphone
   permission flows and spoken Persian lip-sync on a device are not claimed; the code keeps the
   existing honest fallbacks and says so in the UI. This remains a required manual test.
2. **Audio-waveform lip sync:** browsers do not expose the output samples of `SpeechSynthesis`, and
   Petros documents no TTS/STT endpoint, so Noor's mouth follows speech boundary events and the
   answer's own weighted letter timeline (with closure and coarticulation), not a sampled audio
   waveform. An audio-driven analyser would require a TTS service or recorded audio source.
3. **Knowledge base size:** the curated base has 9 official sources with metadata and scoped
   retrieval. It is not a full vector RAG corpus and does not include full guideline texts;
   clinical sign-off on the specialty profiles and source selection remains a human task.
4. **MetaHuman:** the realistic face remains the Rocketbox premium rig; MetaHuman is not
   integrated (needs a desktop Unreal pipeline as documented in `docs/noor-metahuman-pipeline.md`).
5. **Petros capabilities:** `petros-auto` is the only model advertised; `/chat/completions` is
   OpenAI-compatible; no speech endpoint is assumed. Live API calls remain through the existing
   Worker only.

---

## 6. Outstanding configuration requirements

- No new secret is required. Existing optional `PETROS_API_KEY`, and the separate clinic/therapist
  secrets (`CLINIC_CONTACT_KEY`, `CLINIC_API_TOKEN`, `THERAPIST_ACCESS_CODE`) documented in
  `docs/owner-actions.md`, are unchanged.
- A licensed Persian-speaking psychologist should review `server/specialties.ts`,
  `server/knowledgeBase.ts` and the room protocols before clinical sign-off.
- Device testing must be done on real Android Chrome, desktop Chrome and Safari for the voice
  requirements.
