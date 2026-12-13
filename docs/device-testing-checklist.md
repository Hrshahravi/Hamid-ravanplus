# Device testing checklist

What is automated today, what needs a real device, and what to look at on each.

Automated: `e2e/a11y.spec.ts` measures every page at 320, 360, 375, 393, 430, 768, 1024 and 1440
CSS pixels, plus text size, target size, focus visibility and contrast. `e2e/directory.spec.ts` runs
a phone-sized (393×852) pass over the booking calendar and the profile dialog. `e2e/vault.spec.ts`
runs the real IndexedDB lock, wrong passphrase, tamper, export and delete.

**None of that is a physical device.** These are the checks that only a device can answer:

## iPhone / Safari

1. Open the site in Safari (not the in-app browser), rotate once, and scroll the home screen: the
   sticky header and the bottom bar must not jump.
2. Open «مسیرهای درمانی» → the first card → «درخواست وقت مشاوره»: the month grid must be fully on
   screen **without scrolling inside the dialog**, and «ماه قبل» must be disabled on the current month.
3. Tap a day, then «ادامه»، then submit: the keyboard must not cover the name or the mobile field, and
   the receipt must be readable with the keyboard open.
4. Press «بستن» and check the focus ring returns to the card's button (use a Bluetooth keyboard).
5. Lock the phone with the vault unlocked, reopen: the vault must come back **locked**, never open.
6. Turn on Settings → Accessibility → Reduce Motion, reload: the 3D scene must be replaced by the 2D
   backdrop, and no canvas animation may run.
7. Turn on VoiceOver and read the directory: every card must announce its name, its degree line, and
   that its photo, phone, hours and fee need confirmation from the clinic.

## Android / Chrome

1. Same booking path at 360 px width; check that the dialog's bottom sheet is not covered by the
   browser's toolbar.
2. Enable “Force dark” and reload: text must stay readable (the app is dark by design).
3. Enable “Desktop site” and back: the layout must return, not break.
4. Kill the network on the booking step and submit: the receipt must still appear, and must say the
   clinic has not received it — never that it was delivered.

## iPad

1. Split view at half width: the therapist cards must stay one column, not squeeze.
2. Rotate to landscape: the dialog must be centred, with the calendar on screen.

## Every device

- The crisis path: type a Persian and then an English sentence about self-harm into the companion;
  both must return the fixed escalation naming the emergency number and `findahelpline.com`.
- Reload in the middle of the booking form: the form may reset, but no data may be silently stored.
- Two tabs open at once, both submitting: two references, and «درخواستهای من» showing both.

## Known limits of the automation

- No physical iPhone, Android phone or iPad was available in this environment; the automated runs use
  Chromium at the sizes above.
- Core Web Vitals were measured once, on the published site, in Chromium at 393×852:
  LCP 1472 ms (the hero paragraph), CLS 0, TTFB 392 ms. A field measurement (real devices, real
  networks) has not been made.
- The eight-room 3D walk is photographed only by the visual review workflow; a software renderer
  needs minutes for it, so it is not part of the browser-test gate.
