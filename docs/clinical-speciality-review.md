# Clinical review — the areas of expertise in the therapist directory

This document is for the licensed psychologists of the Binesh Novin centre. It separates what the
centre's own page states, what this project proposes, and what needs a professional decision.

Nothing in this repository renames, merges or extends an area of expertise. Every card prints the
phrase exactly as the source page writes it; `src/data/therapists.ts` is the record of that.

## 1. Verified facts — copied from the source page

- Source: the centre's public page “رزومه مشاورین و متخصصین”, read once.
- 46 colleagues are listed. 44 are presented as clinicians; 2 are not (`ابوالفضل امین زاده`, website
  developer and finance manager; `محمدرضا حیدری`, a lawyer). They are kept in the data with their
  category and excluded from the therapist list, from every filter and from the count.
- Those 44 colleagues state **29 distinct areas of expertise** between them. The set is fixed by a
  test (`src/data/specialityGroups.test.ts`) that reads the records, so it cannot drift silently.
- The source states for each person: a name, a degree, professional roles, areas of expertise and a
  credential statement. It does **not** state a photograph, a phone number, a licence number, a clinic
  address, working hours, availability or a fee. The directory therefore shows those as
  «نیازمند تأیید از کلینیک» rather than filling them in.
- The source states in-person, telephone and online consultation for the **centre as a whole**, not
  for a named colleague. The online filter is consequently offered only once a record states it for a
  person, and a line on the page says so.

## 2. Proposal — six families, for navigation only

A phone screen cannot offer 29 chips without burying the list. The proposal groups the same 29
phrases into six families so the row reads as navigation, while each card keeps the phrase verbatim.
The table is `src/data/specialityGroups.ts`; its rationale is repeated here.

| Family | Phrases it holds | Why these belong together |
|---|---|---|
| فردی و روان‌درمانی | مشاوره فردی · رواندرمانگر فردی · روان‌درمانی فردی · روان‌شناسی سلامت | Work with one adult |
| زوج و خانواده | مشاوره خانواده · خانواده · خانواده درمانی · زوج درمانی · زوج درمانگر · مشاوره پیش از ازدواج | Work with a relationship |
| کودک و نوجوان | مشاوره کودک · مشاوره کودک و نوجوان · مشاوره نوجوان · مشاوره بالینی کودک و نوجوان · مشاوره فردی کودک و نوجوان · مشاوره کودک و نوجوان در ایران و آمریکا | Work with a child or a teenager |
| سنجش و استعدادیابی | استعدادیابی · سنجش و ارزیابی کودک و نوجوان | Assessment rather than ongoing therapy |
| پزشکی و انکولوژی | روان‌پزشکی · طب حمایتی و تسکینی سرطان · سایکوآنکولوژی · سایکوانکولوژی · سایکوانکولوژیست | Physicians and supportive oncology |
| رویکردهای تخصصی | نوروتراپی · هیپنوتراپی · سکستراپ · مشاوره تحصیلی · مشاوره فردی در ایران و کانادا | A named technique or a scope of practice |

Two kinds of difference are kept visible rather than hidden by the grouping:

- **Spelling variants of one phrase** are exactly as the page writes them (`سایکوآنکولوژی`,
  `سایکوانکولوژی`, `سایکوانکولوژیست`; `زوج درمانی` / `زوج درمانگر`; `روان‌درمانگر فردی` /
  `روان‌درمانی فردی`). They are **not** merged, because deciding that two phrases are the same is a
  clinical judgement, not a formatting one.
- **A colleague holding several phrases** keeps all of them; the family is a filter, not a label for
  the person.

## 3. Awaiting a professional decision

These three placements are judgement calls, and the proposal is one opinion, not a finding:

1. **`روان‌شناسی سلامت`** — placed with individual work. It is also a medical-adjacent field; should it
   sit with پزشکی و انکولوژی instead?
2. **`مشاوره فردی در ایران و کانادا`** — placed with رویکردهای تخصصی because the phrase is about
   cross-border practice, not a different kind of therapy. Is that the right reading?
3. **`استعدادیابی`** — placed with assessment. It is also child-focused; should the assessment family
   sit under child and adolescent instead of beside it?

Two further questions for the reviewer, which this project should not answer itself:

4. Are the three psycho-oncology spellings one area or three? If one, the card should still print the
   source phrase, but the filter could treat them as one.
5. Should the online/in-person filter be offered per person at all, or only as a note about the centre,
   as it is now?

## 4. What this project does not do

- It does not claim that any colleague holds the credential, the licence or the specialty beyond the
  sentence the clinic's own page writes.
- It does not decide who is qualified for a given request, and it does not route a visitor to a
  particular colleague.
- It does not present the AI companion as a clinician, and it never answers a risk to life with a
  wellness routine: that path is fixed text naming the emergency number and a crisis line.

## 5. Sign-off

| Question | Reviewer | Date | Decision |
|---|---|---|---|
| Families as proposed |  |  |  |
| `روان‌شناسی سلامت` placement |  |  |  |
| Cross-border practice phrase |  |  |  |
| Assessment family placement |  |  |  |
| Psycho-oncology spellings |  |  |  |
| Online filter per person |  |  |  |

Until the table is signed, the families stay in the code as a proposal, and no card, count or profile
changes because of them.
