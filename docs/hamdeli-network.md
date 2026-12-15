# شبکه همدلی (Hamdeli Network) — MINDVERSE UI/UX transfer

The Social screen (`#/community`) of RavanPlus now renders the MINDVERSE application from
[`pedrammokarrami/Hamid-ravanplus-social`](https://github.com/pedrammokarrami/Hamid-ravanplus-social) at its `main`
tip `41d488984edde1d29b903c53d5cafe5f427f9f4c` ("chore: initialize project scaffolding — Configure Vite, PWA,
Tailwind CSS, and global design system").

## What was replaced

Only the Hamdeli Network UI: `src/App.tsx` no longer renders `CommunityCircles` on the `community` screen; it
lazy-loads `src/hamdeli/HamdeliNetwork.tsx` instead. RavanPlus's header, screens (Calm Hub, Pathways, Rooms,
companion chat), language switch, voice, style guide, accounts, server, Worker and environment files are untouched.

## Where the reference lives

The reference files were downloaded byte-for-byte into `src/hamdeli/`, keeping the reference's relative directory
structure and file names so its imports stay valid:

| Reference | Here |
| --- | --- |
| `src/App.tsx` | `src/hamdeli/MindverseApp.tsx` |
| `src/index.css` | `src/hamdeli/mindverse.css` |
| `src/components/...` | `src/hamdeli/components/...` |
| `src/features/...` | `src/hamdeli/features/...` |
| `src/domain/...`, `src/motion/...`, `src/worlds/...`, `src/audio/...` | same paths under `src/hamdeli/` |

Not transferred: the reference's `src/main.tsx`, `index.html`, `vite.config.ts`, `tsconfig.json`, PWA manifest,
icons and service worker (RavanPlus keeps its own shell and GitHub Pages deployment), its docs, and the server
packages it never used (`@google/genai`, `express`, `dotenv`, `esbuild`).

## Integration decisions

- **Wrapper**: `src/hamdeli/HamdeliNetwork.tsx` mounts `<MindverseApp />` inside
  `<div class="hamdeli-embed min-h-screen" dir="rtl" lang="fa-IR" data-testid="hamdeli-network">`.
  The module started as the reference's English LTR UI; it is now Persian-first (RTL, Vazirmatn,
  Persian copy and numerals, logical layout) — see `docs/mindverse-persian-localization.md` and
  `docs/mindverse-production-audit.md`.
- **Tailwind**: `mindverse.css` drops the reference's `@import "tailwindcss"` and dark variant (RavanPlus's
  `src/index.css` already has them). `@custom-variant dark (&:where(.dark, .dark *));` was added to RavanPlus's
  `src/index.css`; RavanPlus declares no `dark:` utility of its own. The reference's global base font rules are
  scoped to `.hamdeli-embed`, and RavanPlus's Phase-2 utility overrides (type size, 44px targets, muted tones)
  exclude `.hamdeli-embed *` so the module keeps the reference's own type scale and touch sizes.
- **Fonts**: `index.html`'s Google Fonts link gained DM Sans (the reference's body face); Plus Jakarta Sans and
  JetBrains Mono were already loaded.
- **Pictures**: the reference's nine JPGs moved to `public/hamdeli/images/` (the reference copied them into the
  build root with a Vite plugin). RavanPlus is published under `/Hamid-ravanplus/` with a relative base (`./`),
  so the reference's root-relative `/src/assets/images/...` would 404. `src/hamdeli/media.ts` exports `mvAsset()`,
  which turns each reference literal into `${BASE_URL}hamdeli/images/<file>`; the call sites keep the reference's
  literal inside `mvAsset(...)`. This also keeps `node:test` from importing `.jpg` files (the unit test imports
  the seed data, not the media URLs).
- **Dependency**: `gsap` (`^3.15.1`) was added to `package.json`; the reference's motion engine imports it. The
  reference's other runtime packages were already present (React 19, motion, lucide-react, three, Tailwind v4).
- **RavanPlus chrome clearance**: the module's own sticky header sits under RavanPlus's sticky header (`top: 4rem`)
  and its mobile dock sits above RavanPlus's mobile bottom bar (`bottom: calc(3.75rem + env(safe-area-inset-bottom))`);
  `FloatingSpatialNav.tsx` gained the `hamdeli-top-nav` / `hamdeli-mobile-dock` classes used by those rules.
  On the `community` screen RavanPlus's `<main>` is full-bleed and uses `AmbientBackdrop` instead of the WebGL
  `ImmersiveSanctuary`, so only the module's own 3D contexts run.
- **Html classes**: `MindverseApp` toggles `dark` and `calm-motion` on `<html>` from its own state (as the
  reference does) and restores the classes it found when it unmounts, so leaving the module returns RavanPlus to
  its own appearance.
- **State**: the module keeps its own `localStorage` key `mindverse_client_state_v2`; none of RavanPlus's state,
  accounts, APIs or environment variables are shared or changed.

## Tests

- `e2e/hamdeli.spec.ts` — arrival portal, persistence, Persian RTL wrapper, 390px dock/header clearance, and
  each of the module's destinations (Connect full-screen chat, Clubs levels 1–3, Meditate HUD and vault log,
  Academy quiz/companion/crisis handoff/events, Wellness journal/habit/export/clear, Settings and Admin console,
  crisis modal, and the other RavanPlus screens after leaving the module).
- `e2e/social-visual.spec.ts` — photographs the Hamdeli Network (arrival, header, Universe, Connect, Clubs,
  Meditate and its drawer) at 390, 430, 768 and 1440px into `visual-review/social/` and records page errors,
  console errors, failed requests, overflow and broken pictures in `notes.txt`.
- `src/hamdeli/domain/rules.test.ts` — runs in `npm test` (crisis detection, age gates, club RBAC, breathing
  phases, wellness stats, club filtering and unread counts).
