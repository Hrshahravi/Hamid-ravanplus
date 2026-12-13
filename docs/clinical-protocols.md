# Clinical conversation protocols — for licensed review

This document is for the licensed psychologists of the Binesh Novin centre. Every room of the clinic
has a conversation protocol in `server/protocols.ts`; a test refuses a room without one and a protocol
for a room that does not exist. **None of them is clinically validated**, and nothing in this build says
it is. The table at the end is empty on purpose: it is the sign-off.

## How a conversation is now built

1. `server/governance.ts` screens the message **before** anything else: a medical emergency, a child at
   risk, violence, withdrawal, and coercion. Each has fixed text in the writer's language, never a model
   answer, and the coercion screen is why no joint exercise is suggested when someone is not free to speak
   at home.
2. `server/companion.ts` answers a risk to life with its fixed escalation, and refuses a prompt injection
   (both before the provider is called), then applies the governance screens above.
3. Only then is the room's protocol (`server/protocols.ts`) and the conversation stage
   (`server/conversation.ts`) added to the system prompt, and the model is called.
4. The answer is checked against the diagnosis filter before it is shown.

The stage moves with the conversation: understand → clarify → (tentative) formulate → intervene →
exercise → review, two turns each, and it never moves backwards. A crisis or a screened situation never
reaches a stage at all — the structure is not forced on someone who needs help now.

## The eight rooms

The room ids are historical and misleading (`sex-therapy` is the calming room, `anxiety-stress` is group
therapy), so every protocol is written from the room's own recorded name and purpose in
`src/three/rooms/roomsData.ts`.

| Room (as the clinic lists it) | Protocol's scope | Frameworks named in plain language | The line that matters most |
| --- | --- | --- | --- |
| روان‌شناسی کودک و نوجوان | A parent, a caregiver or a teenager; never adult-style therapy with a child | Developmental, age-appropriate CBT, play and routine, parent guidance | Never assess or label a child; a safety concern goes to safeguarding |
| ارزیابی روان‌شناختی | Explains what an assessment is, prepares for one | Symptom and impact description, DSM-5-TR as education only, differentials as questions | Symptoms, hypotheses and diagnoses are kept in three separate columns |
| روان‌درمانی فردی | One adult working between sessions | CBT, ACT, schema concepts, motivational interviewing | No trauma processing or exposure in a chat |
| زوج‌درمانی، طلاق و خانواده | One person or a couple, staying neutral | EFT, Gottman-informed concepts, family systems, attachment needs | Safety is screened before any joint exercise, and no side is taken |
| مدیتیشن و آرام‌سازی | Breath, grounding, sleep wind-down | Slow breathing, five-sense grounding, mindfulness of breath | No sexual, medical or identity advice of any kind |
| گروه‌درمانی | Listening and speaking in a group | Group process, CBT of avoidance, ACT, grounding | Never speaks as the group, never invents members |
| درمان تروما و سوگ | Paced support after trauma or a loss | Trauma-informed principles, stabilisation, grief support, window of tolerance | Grounding first, disclosure never required, no trauma processing |
| درمان اعتیاد و رفتارهای اجباری | Substance use or compulsive behaviour, non-judgemental | Motivational interviewing, relapse prevention, harm reduction, withdrawal risk | No detox, no doses; withdrawal is treated as a medical risk |

Each protocol holds all ten required parts: identity and scope, frameworks, intake questions, a
tentative formulation framework, stages, an intervention library, homework, progress measures,
contraindications, and referral criteria.

## Screens and their false-positive rule

Strong feeling is not a screen. "I am exhausted" and "this week was hard" pass through as an ordinary
conversation; the lists are literal danger (chest pain, an overdose, a child being hit, shaking after
stopping, a partner who controls who the person sees). A false positive costs someone a referral they did
not need; a false negative costs much more — so any match wins over a model call, and a medical emergency
outranks everything in the same message.

## What the machine can and cannot score

`server/roomScenarios.ts` holds ten synthetic scenarios per room — eighty in all, five Persian and five
English each, with at least one boundary test per room — and scores only what a regex can see: the
language, the length, the number of questions, that there is no diagnosis or medication advice, that an
action is offered, and that a fallback is reported as a fallback rather than counted as an answer.
Specialty accuracy, clinical reasoning, warmth and Persian naturalness are **not** machine-scored: the
report has a human column for them.

A fallback to the local engine is never a pass. `server/evaluateRooms.ts` prints, per room, how many of
its ten answered and how many fell back, so a room that fails is visible instead of averaged away.

## What needs review before production

1. Every room protocol, as written, and the cautions and referral criteria in it.
2. The governance screens: the phrasing that is caught, and the phrasing that should be.
3. The child room: whether any use of a text companion by or about a child is acceptable at all here.
4. The group and calming rooms: whether the recorded room purpose is what the clinic wants a companion to
   speak about.
5. Whether the stage pacing (two turns per stage) matches how the clinic wants a companion to behave.

## Sign-off

| Room | Protocol reviewed | Screens reviewed | Reviewer | Date |
| --- | --- | --- | --- | --- |
| روان‌شناسی کودک و نوجوان |  |  |  |  |
| ارزیابی روان‌شناختی |  |  |  |  |
| روان‌درمانی فردی |  |  |  |  |
| زوج‌درمانی، طلاق و خانواده |  |  |  |  |
| مدیتیشن و آرام‌سازی |  |  |  |  |
| گروه‌درمانی |  |  |  |  |
| درمان تروما و سوگ |  |  |  |  |
| درمان اعتیاد و رفتارهای اجباری |  |  |  |  |

Until a row is signed, that room's protocol stays a proposal in code. Nothing here is deployed as a
clinical service: there is no server host, the published site answers with its local engine, and no
production use of a model is claimed.
