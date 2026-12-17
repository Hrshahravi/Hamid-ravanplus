# MINDVERSE — Persian localization (شبکه همدلی)

The Hamdeli Network inside RavanPlus (`#/community`) is Persian-first: the module root is
`dir="rtl" lang="fa-IR"`, its fonts are Vazirmatn (display, body and mono fallback), and
every visible element is Persian. The existing Liquid Glass / MINDVERSE visual design, the
layout, the interactions and RavanPlus are kept as they were.

## 1. Screens and components translated

| File | What is Persian now |
| --- | --- |
| `src/hamdeli/HamdeliNetwork.tsx` | Module root: `dir="rtl"`, `lang="fa-IR"` (`hamdeli-embed min-h-screen`). |
| `src/hamdeli/MindverseApp.tsx` | Offline banner («حالت پناهگاه بدون اینترنت…»), footer (age tier, Academy, Wellness vault, Settings, crisis line), quick check-in text, persisted labels («همین حالا»). |
| `src/hamdeli/components/ArrivalPortal.tsx` | Arrival title «جهانی تازه برای ارتباط انسانی و سلامت روان», subtitle, «ورود به MINDVERSE», progress percent as «۴۸٪», mirrored arrow. |
| `src/hamdeli/components/navigation/FloatingSpatialNav.tsx` | Four destinations (جهان، گفتوگو، انجمنها، مراقبه), wordmark, search/notifications/profile tooltips and aria labels, Spotlight modal (اتاق جستجو، دستهها، ورود، دقیقه), notifications drawer (خواندن همه، خالی), profile drawer (پناهگاه شخصی، خزانهٔ سلامت خصوصی، آکادمی روانشناسی و مراقبت، رویدادهای جامعه، آسایش و اداره، مه روزانه/شب کیهانی، حالت آرام، تنظیمات، کنسول نظارت، حمایت فوری بحران، نصب برنامه). |
| `src/hamdeli/components/ds/GlassPrimitives.tsx` | PWA install controls («نصب برنامه»، «نصب روی iOS» and the guide), the crisis sanctuary («لازم نیست این بار را تنها حمل کنید»), immediate human support, hotline cards with real `tel:`/`sms:`/https links, Iran's 123/1480 line, the 4-7-8 breathing button and «بازگشت به MINDVERSE». |
| `src/hamdeli/components/ds/LiquidGlass.tsx` | Dialog/drawer defaults and close labels («پنجره»، «بستن …»), tab counts in Persian numerals, RTL drawer slide and logical menu alignment. |
| `src/hamdeli/features/universe/UniverseHomeView.tsx` | Greeting, universe heading, privacy line, «ورود به پناهگاه سهبعدی», «باز کردن گفتوگو», «حمایت بحران», featured sanctuary and 5-minute breath, the mood check-in («سرجایم، آرام، ساکت، سنگین، غرقشده»), «باز کردن خزانه», human resonance cards, workshop/club/experts cards and the age-tier line. |
| `src/hamdeli/features/connect/ConnectView.tsx` | Heading «بیسروصدا گفتوگو کنید، با آهنگ خودتان», People/Conversations/Requests tabs, people search and language filter (همهٔ زبانها، فارسی، انگلیسی، فرانسوی), minor-protection notice, person cards (ارتباط دوسویه، افزودن دوست، پیام), requests (درخواستهای دوستی/پیام/انجمن، پذیرفتن، رد، باز کردن گفتوگو، عضویت در انجمن). |
| `src/hamdeli/features/connect/ChatExperience.tsx` | Inbox (همه/خواندهنشده/گروهها/درخواستها، «پیام تازه»، «جستجوی گفتوگوها»), new-chat modal, full-screen chat header, search-in-chat, pinned strip, call overlay (marked as a simulation), bubbles (بازفرستادهشده، پاسخ، سرویس read/sent، ویرایششده), message menu (پاسخ، بازفرستادن، سنجاق، ویرایش، حذف), reactions, composer, attachments (عکس، دعوت به مراقبهٔ سهبعدی), voice note (ضبط/ارسال/پخش), forward modal. |
| `src/hamdeli/features/clubs/ClubsView.tsx` | Discovery («حلقهٔ آرام خود را پیدا کنید»، دستهها، «ساخت انجمن»), club home (بازتاب ویژه، گردهمایی بعدی)، club space (فید، اتاقها، رویدادها، ثبت بازتاب، ورودی پیام اتاق، اتاقهای صوتی/تصویری marked as نمایشی), stewardship drawer (نقش، تاریخچهٔ سرپرستی), create-club modal. |
| `src/hamdeli/features/meditate/MeditateView.tsx` | Worlds strip, breath phases (دم/نگهداری/بازدم/استراحت), Persian clock (`faClock`), «شروع مراقبه»، «توقف/ادامه»، «صدا»، «خروج»، saved banner «… دقیقه در … در خزانهٔ سلامت خصوصی ذخیره شد.», the soundscape drawer (ریتم تنفس، مدت هدف، حالت نمایش، ترکیب صدا، متن همراه). |
| `src/hamdeli/features/academy/AcademyCareView.tsx` | Tabs (آکادمی (۱۸)، همراه هوشمند، متخصصان، رویدادها), educational notice, 18 domain chips, article meta, «منابع علمی», «آزمون کوتاه دانش» (درست/نکته), companion modes, «منابع:», «پرسش از همراه آموزشی هوشمند»، expert cards (تأییدشده، زمانهای در دسترس، رزرو), events (میزبانی رویداد، ساخت کارگاه، انتشار رویداد، ثبتنام/همراه شدهاید). |
| `src/hamdeli/features/wellness/WellnessView.tsx` | «خزانهٔ سلامت شخصی»، «خروجی JSON»، «پاک کردن گزارشها»، averages (خلق/خواب/دقیقهها/عادتها), private journal tabs (خلق، خواب، شکرگزاری، یادداشت), «ذخیرهٔ یادداشت خصوصی»، «پیگیری آرام عادتها»، «تاریخچهٔ مراقبه». |
| `src/hamdeli/features/admin/SettingsAdminView.tsx` | Privacy & appearance heading, theme (رفتن به روشن/تیره), calm mode (روشن کردن حالت آرام / آرام: روشن), profile visibility (عمومی، فقط دوستان، خصوصی), persona preview («پاک کردن دادهٔ این دستگاه»), moderation queue (رسیدگی/رد, وضعیت باز/رسیدگیشده/ردشده), feature flags (فعال/غیرفعال), and the local-only storage notice. |
| `src/hamdeli/domain/rules.ts` | All companion replies and mode summaries, the crisis reply, the clinical boundary reply, direct-message safety reasons, club categories (همه، روانشناسی، ذهنآگاهی، فرزندپروری، روابط، رشد شخصی، هوش هیجانی، خواب، خانواده، رشد کودک، مراقبه). |
| `src/hamdeli/domain/seedData.ts` | 18 Academy domains, 10 meditation worlds (names, subtitles, practice labels, guided transcripts), 4 articles (titles, summaries, bodies, quiz prompts/options/explanations), 4 experts (names, bios, languages, slots), 5 personas (names, bios, interests, regions), 3 feed posts and a comment, 3 conversations and their messages, 4 clubs with channels, messages, feed posts and audit logs, 3 events, 3 journals, 3 habits, a meditation log, 2 goals, a report, 3 notifications and the companion welcome. |
| `src/hamdeli/fa.ts` (new) | `faNum`, `faCount`, `faPct`, `faClock`, `faAgeTier`, `faPlatformRole`, `faClubRole`, `faCompanionMode`, `faVisibility`, `faSpecialty`, `faEventCategory`. |
| `src/hamdeli/mindverse.css` | Vazirmatn for display/body/mono, `letter-spacing: 0` for the joined script (`.tracking-tight` reset), Persian line-height, `unicode-bidi: isolate` for `dir="ltr"` spans. |

## 2. Strings kept in Latin script on purpose

Nothing in the module shows English interface copy now; the remaining Latin text is
deliberately kept:

- **Brand names and technical names:** `MINDVERSE`, `RavanPlus`, `iOS`, `JSON`, `MINDVERSE`
  in the Spotlight title, the export file name `mindverse-private-wellness-export.json`.
- **Usernames and handles:** `@alex.horizon`, `@sara.sketches`, `@dr.mina.rahimi`,
  `@daniel.cedar`, `@leila.stillwater` (shown with `dir="ltr"` and isolate).
- **Licence and credential codes:** `PSY-CA-48219`, `PSY-NY-77104`, `MD-UK-90412`,
  `LMFT-OR-31908`, `GMC`, and the jurisdictions/codes inside the expert cards.
- **Hotline numbers and URLs:** `988`, `741741` (in the companion text), `111`, `999`, `112`,
  `123`, `1480`, `988lifeline.org`, `findahelpline.org` — these are dialling/address
  identifiers and must stay as written.
- **Scientific references:** the citation lines under «منابع علمی» are the reference titles
  in their original English (technical content), numbered with Persian numerals.
- **Data identifiers:** `data-testid` values, route ids and the announcement keys
  (`all`, `friends`, `unread`) stay Latin so behaviour and tests keep working.

## 3. RTL and mobile fixes

- **Direction and language:** module wrapper `dir="rtl" lang="fa-IR"`; RavanPlus's own
  `html` keeps `dir="rtl" lang="fa-IR"` in Persian and `en-US`/`ltr` when the visitor
  switches RavanPlus to English. The module is Persian in both cases, so the UI no longer
  depends on the surrounding language.
- **Typography:** Vazirmatn loads from the existing Google Fonts link. Persian headings use
  a 1.45–1.55 line-height, body text 1.8, and negative tracking is removed from Persian
  text only (Latin brand wordmarks keep their tracking).
- **Drawers:** the profile and notifications drawers open from the inline end — in RTL the
  left edge — with the spring sliding in from the left (`x: '-100%' → 0`) and rounded
  corners on the inline-start side (`rounded-s-3xl rounded-e-none`).
- **Menus and message actions:** the message action button sits on the inline-start side
  for the visitor's own bubble and the inline-end side for others (`-start-9` / `-end-9`);
  the message menu aligns to the bubble's inline edge (`end-0` / `start-0`), so it never
  runs off the screen in RTL.
- **Icons:** search/input icons and badges use `start-*`/`end-*` (`start-3.5`, `start-4`,
  `start-11`, `end-1`), the profile chip is `ps-1 pe-2.5`, and directional glyphs
  (arrows, send, reply, forward, play) mirror with `rtl:-scale-x-100` or `rtl:rotate-180`.
- **Alignment:** `text-left` → `text-start`, `text-right` → `text-end`, `pl-*`/`pr-*` →
  `ps-*`/`pe-*`, `ml-*` → `ms-*`, `-translate-x-1/2` centring kept for centred pills.
- **Message bubbles:** own messages sit on the inline-start (left in RTL) and others on the
  inline-end; text inside bubbles aligns naturally, with `whitespace-pre-wrap`.
- **Search, forms and composers:** inputs keep `text-start`, the composer sends on Enter in
  RTL, and the textarea/inputs never flip their typing direction.
- **Mobile:** the module sits inside RavanPlus's shell: its sticky header is offset under
  RavanPlus's header (`top: 4rem`) and its dock above RavanPlus's mobile bar
  (`bottom: calc(3.75rem + env(safe-area-inset-bottom))`). Because RavanPlus's `h-16`
  header also pushes the module down, the full-height chat view and the meditate stage
  subtract that 4rem in `mindverse.css`, so the composer and the meditation controls stay
  inside the viewport rather than ~40px below its bottom edge; on phones (≤767px) the
  meditation picker controls lift above the module dock while the picker shows. Measured on
  the live site: 393×852 has no horizontal overflow, header top 65, dock bottom 792 with
  RavanPlus's mobile bar at 807, the meditate picker controls at 605–705 (clear of the
  dock at 729), and the desktop 1280×800 chat shows the composer at
  730–772 with `window.scrollY = 0` after sending (the chat header stays at 173–196).
- **Chat scrolling:** sending a message scrolls the message list itself (`scrollTop`), never
  the window, so the chat header is not hidden under RavanPlus's sticky header.

## 4. Numbers and dates

Every count, date, clock and percentage shown to the visitor goes through `fa.ts`:
destination and tab counts, notification and unread counts, member counts and RSVP counts,
mood scores (`۴ از ۵`), sleep hours (`۷٫۵ ساعت`), meditation minutes and clock
(`۰۰:۰۵ / ۰۵:۰۰`), progress (`۴۸٪`), quiz numbering, the age tiers, the companion
history times and the seeded Persian dates (`امروز · ۰۸:۱۵`, `۲ ساعت پیش`).

## 5. Verification

- `npm test` (unit tests, including `src/hamdeli/domain/rules.test.ts`) — see the commit
  report in `docs/mindverse-production-audit.md`.
- `e2e/hamdeli.spec.ts` — Persian RTL arrival, navigation, Connect, Clubs (levels 1–3),
  Meditate, Academy & Care, Wellness vault, Settings/Admin, crisis modal, RavanPlus screens
  after leaving; also the RTL describe with RavanPlus's Persian first visit and a 390px phone.
- `e2e/social-visual.spec.ts` — passes in the visual-review workflow (1m02s on
  `85832fe`) and publishes Persian screenshots at 390, 430, 768 and 1440px:
  `visual-review/social/` holds the arrival (390) and universe, header, connect,
  clubs, meditate, drawer, profile, academy and wellness at every viewport;
  `notes.txt` reports `overflow=0 dir=rtl lang=fa-IR font=Vazirmatn broken=[]`
  for all four viewports.
- Live site: `https://hrshahravi.github.io/Hamid-ravanplus/`.
