# Noor Persian lip-sync test plan

This plan is for verifying Persian speech and mouth shapes on the current Rocketbox Noor and on any future MetaHuman candidate. It separates what can be checked automatically from what needs a real phone and a Persian voice.

## 1. What exists now

| Piece | Where | Status |
| --- | --- | --- |
| Five-vowel Persian map (Rocketbox) | `src/voice/avatarVisemes.ts` | Live: `aa, E, I, O, U, rest`; letter-based and elapsed-clock fallback |
| Fifteen-shape vocabulary (MetaHuman prep) | `src/voice/metaVisemes.ts` | Unit-tested only; not wired into the avatar yet |
| Speech boundary hook | `src/voice/useSpeechVoice.ts` | Uses browser `boundary` events, character clock if absent; local only |
| Avatar viseme application | `src/three/consult/ConsultantAvatar.tsx` | Drives the five vowel shapes when present, with jaw/fallback motion |
| Rocketbox shapes | `public/models/ravanplus-noor-hd.glb` / `-lite.glb` | File contains ARKit 52/52 and Persian visemes 5/15 (`AA_VI_10_aa` … `14_U`); runtime keeps 26 ARKit + 5 visemes |
| MetaHuman shapes | not created | The candidate must export all 15 (`AA_VI_00_Sil` … `AA_VI_14_U`) |

The current consonant handling on Rocketbox is approximate: the ten consonant shapes were dropped at build time, so `metaVisemes.ts` maps consonants to the closest vowel shape only when a 15-shape rig is absent. On MetaHuman, the full consonant shapes must drive directly.

## 2. Automated checks (no phone needed)

Run through `npm test` and the CI workflows:

- `src/voice/avatarVisemes.test.ts` — the five-vowel map and boundary/elapsed helpers.
- `src/voice/metaVisemes.test.ts` — all 15 canonical shape names, Persian letter map, 5-vowel fallback, `visemeCapabilities()` and `resolveVisemeShape()`; verifies a Rocketbox-like mesh reports only 5 visemes and a full mesh reports 15.
- `src/voice/persianVoice.test.ts` — Persian voice selection / missing-voice behaviour.
- `scripts/noor/assetGate.mjs` via `.github/workflows/noor-asset-gate.yml` — requires 15/15 Persian visemes and 52/52 ARKit shapes on a MetaHuman candidate, and reports the Rocketbox baseline of 5/15.
- `src/three/avatar/psychologistAsset.test.ts` — the current runtime asset expectations (including the five kept viseme names).

These check names, mapping and capabilities. They do **not** prove that the mouth looks right on a screen or moves in time with spoken audio.

## 3. Manual device test (real Persian speech)

Requirements: a phone or desktop with WebGL and at least one Persian text-to-speech voice (the voice panel says so if none exists). Use the real app on the deployed Pages site or preview, not a mock.

### Procedure

1. Open the companion chat page or the consultation page, send a text message, and turn on spoken answers.
2. Confirm the voice panel reports a Persian voice. If it reports none, record that device state as a blocker, not a failure of the face.
3. Say/send each phrase below (text or microphone) and watch the mouth, jaw and lips:
   - `سلام، حالت چطور است؟` — tests س/ل/آ/م, ج/ط/و/ر, س/ت.
   - `امروز حالم کمی بهتر است.` — tests ا/م/ر/و/ز, ح/ا/ل/م, ب/ه/ت/ر.
   - `بیا یک نفس آرام بکشیم.` — tests ب/ی/ا, ن/ف/س, ک/ش/ی/م (lips close on ب, teeth/lip on ف, rounded on ش).
   - `می‌توانم با تو دربارهٔ نگرانی‌ام حرف بزنم.` — tests م/ی/ت/و/ا/ن/م, ب/ا, د/ر/ب/ا/ر/ه, ن/گ/ر/ا/ن/ی, ح/ر/ف, ب/ز/ن/م.
   - `فقط چند دقیقه آرام نفس بکش.` — tests ف/ق/ط, چ/ن/د, د/ق/ی/ق/ه, آ/ر/ا/م.
   - `من اینجا هستم و به حرفت گوش می‌دهم.` — mixed closed-lip, sibilant and vowel shapes.
4. Observe and record for each phrase:
   - lips visibly close on ب/پ/م (and on the silence between words);
   - lower lip/teeth movement on ف;
   - rounded/small mouth on و/ش/چ/ج and on O/U;
   - open jaw on آ/ا and a calm smile remain when idle;
   - the mouth stops moving and returns to rest when speech ends;
   - no stuck-open jaw, frozen viseme, or shape remaining after a sentence;
   - lip movement begins with the spoken word (not seconds early or late).
5. Repeat one phrase in each of the eight clinic rooms (or room chat contexts) to confirm the same avatar and voice behaviour in every room; the rooms differ in prompts, not in the lip-sync driver.
6. On a phone, repeat with the screen rotated / at 320–390 px width and note FPS and any dropped frames.

### Recording template

| Date | Device / browser | Voice | Phrase | Lips close (ب/پ/م) | Labiodental (ف) | Rounded (و/ش) | Vowels | Stops at end | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  | سلام، حالت چطور است؟ |  |  |  |  |  |  |
|  |  |  | بیا یک نفس آرام بکشیم. |  |  |  |  |  |  |
|  |  |  | فقط چند دقیقه آرام نفس بکش. |  |  |  |  |  |  |

## 4. Acceptance gates

**Current Rocketbox (fallback):**
- Five vowel shapes present and moving; jaw/fallback motion active; no frozen mouth.
- The browser's boundary event or elapsed clock produces continuous movement, and speech end returns to rest.
- Known limitation: no distinct consonant shapes (ب/پ/م closing, ف, س/ش) because the ten consonant shapes are missing from the built asset; this is documented, not hidden.

**Future MetaHuman candidate:**
- Asset gate passes 15/15 Persian visemes and 52/52 ARKit shapes.
- Runtime capability check sees 15/15 and drives the consonant shapes directly; the five-vowel fallback remains for Rocketbox only.
- All phrases above pass the observation table on a real device with a Persian voice.
- Speech end always returns the mouth to rest; no visible shape sticks.
- No CPU vertex deformation; the face is driven by morph targets only.
- Performance stays within the mobile budget on a physical phone.

## 5. Current result

- Automated mapping, capability and asset-gate checks are in place and passing (`npm test` / Noor asset gate workflow at the latest verified commit).
- **Actual spoken-audio lip-sync has not yet been verified on a physical device**; this remains a required gate before claiming MetaHuman lip-sync quality and is a known limitation of the current Rocketbox fallback (5 vowel shapes only).
- No MetaHuman asset exists yet; this plan is ready to be executed when the first candidate GLB is placed at `public/models/noor-metahuman.glb`.
