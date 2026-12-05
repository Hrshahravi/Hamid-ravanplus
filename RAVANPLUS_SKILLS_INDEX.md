# RAVANPLUS_SKILLS_INDEX.md

فهرست مهارت‌های نصب‌شده، بازاستفاده‌شده، رد‌شده و قواعد فعال‌سازی برای RavanPlus.
Index of installed, reused and rejected skills, plus the activation rules the coding agent must follow.

- Repository: https://github.com/Hrshahravi/Hamid-ravanplus/
- Live: https://hrshahravi.github.io/Hamid-ravanplus/
- Workspace: project-local `.claude/skills/<name>/SKILL.md` (the folder this project's agent loads).
- Prepared: 2026-12-05 on branch `feat/immersive-3d`; restore point `backup/pre-3d-transformation`.

Each skill is an instruction package, not a dependency and not a guarantee. Every entry below was
downloaded from its source repository, its `SKILL.md` was read in full, and its license was checked.

---

## 1. Installed skills (20)

### 3D architecture — 4

| Skill | Source | License | Purpose | Activate when | Status |
|---|---|---|---|---|---|
| `41-threejs` | github.com/JustineBijuPaul/frontend-ai-skills → `skills/41-threejs/SKILL.md` | MIT | Scenes, cameras, meshes, materials, textures, loaders, lighting, controls, disposal | Any Three.js scene, mesh, material, light or GPU-resource change | Installed, read |
| `42-react-three-fiber` | same repo → `skills/42-react-three-fiber/SKILL.md` | MIT | `<Canvas>`, hooks, scene composition, animation loops, lifecycle | Any React Three Fiber canvas or frame-loop work | Installed, read |
| `43-drei` | same repo → `skills/43-drei/SKILL.md` | MIT | R3F helpers: cameras, controls, loaders, staging, text, environments | Only when a drei helper replaces hand-written code and the bundle cost is justified | Installed, read |
| `44-webgl` | same repo → `skills/44-webgl/SKILL.md` | MIT | WebGL architecture, GPU resources, buffers, shaders, constraints | WebGL capability detection, quality profiles, GPU budget, fallback | Installed, read |

### Animation — 3

| Skill | Source | License | Purpose | Activate when | Status |
|---|---|---|---|---|---|
| `21-animation-fundamentals` | same repo → `skills/21-animation-fundamentals/SKILL.md` | MIT | Timing, easing, interpolation, lifecycle, accessibility | Any new motion, 4-2-6 timing, transitions, micro-interactions | Installed, read |
| `26-motion-react` | same repo → `skills/26-motion-react/SKILL.md` | MIT | Motion for React: spring, layout, gesture, presence (the repo already depends on `motion` ^12) | Any component animation in React | Installed, read |
| `50-motion-accessibility` | same repo → `skills/50-motion-accessibility/SKILL.md` | MIT | `prefers-reduced-motion`, meaningful static alternatives | Every animated surface, before shipping | Installed, read |

### UI/UX — 5

| Skill | Source | License | Purpose | Activate when | Status |
|---|---|---|---|---|---|
| `07-responsive-design` | same repo → `skills/07-responsive-design/SKILL.md` | MIT | Desktop, tablet, mobile, touch, unusual viewports | Any layout or breakpoint change | Installed, read |
| `08-ui-ux-design` | same repo → `skills/08-ui-ux-design/SKILL.md` | MIT | Hierarchy, affordances, spacing, typography, interaction | Any screen redesign or new interaction | Installed, read |
| `09-design-systems` | same repo → `skills/09-design-systems/SKILL.md` | MIT | Tokens, components, variants, governance | Any token, type-scale, color or component-system change | Installed, read |
| `11-accessibility` | same repo → `skills/11-accessibility/SKILL.md` | MIT | Keyboard, screen reader, reduced motion, low vision | Every interactive element and every release | Installed, read |
| `frontend-design` | github.com/anthropics/skills → `skills/frontend-design/SKILL.md` | Anthropic Skills license (`LICENSE.txt`) | Distinctive, intentional visual design; anti-template judgement | New visual direction, hero, typography, palette | Installed, read |

### Mobile optimization — 3

| Skill | Source | License | Purpose | Activate when | Status |
|---|---|---|---|---|---|
| `17-frontend-performance` | JustineBijuPaul repo → `skills/17-frontend-performance/SKILL.md` | MIT | Rendering, JS, network, fonts, hydration, memory | Bundle or render budget, Web Vitals, lazy loading | Installed, read |
| `18-image-optimization` | same repo → `skills/18-image-optimization/SKILL.md` | MIT | Responsive delivery, decoding, caching, formats | Any new image or the 3.8 MB JPG set | Installed, read |
| `60-internationalization` | same repo → `skills/60-internationalization/SKILL.md` | MIT | Locales, scripts, directionality, dates, numbers | EN/FA copy, RTL, `lang` attributes, translated content | Installed, read |

### Security — 1

| Skill | Source | License | Purpose | Activate when | Status |
|---|---|---|---|---|---|
| `16-frontend-security` | same repo → `skills/16-frontend-security/SKILL.md` | MIT | XSS, CSRF, secrets, auth, untrusted content, dependencies | Any storage, API key, user content or dependency change | Installed, read |

### Testing — 1

| Skill | Source | License | Purpose | Activate when | Status |
|---|---|---|---|---|---|
| `55-frontend-testing` | same repo → `skills/55-frontend-testing/SKILL.md` | MIT | Components, interactions, a11y, state, routes, critical flows | Every change that claims to work | Installed, read |
| `webapp-testing` | anthropics/skills → `skills/webapp-testing/SKILL.md` | Anthropic Skills license | Playwright interaction, screenshots, console logs | Browser verification of the live or preview build | Installed, read |

### Project orchestration — 2

| Skill | Source | License | Purpose | Activate when | Status |
|---|---|---|---|---|---|
| `01-frontend-architecture` | same repo → `skills/01-frontend-architecture/SKILL.md` | MIT | Boundaries, conventions, implementation strategy | New module, folder, data layer or state decision | Installed, read |
| `70-frontend-skill-router` | same repo → `skills/70-frontend-skill-router/SKILL.md` | MIT | Routes a request to the smallest useful skill set; quality gates | Start of every non-trivial task | Installed, read |

---

## 2. Groups with no verified skill (honest gaps)

- **Character development**: no `character-design`, `rigging`, `facial-animation`, `lip-sync` or `vrm`
  skill exists in either verified source repository. Do not install a name that only sounds relevant.
  Until one is verified, the 3D companion is built with Three.js/R3F primitives under `41-threejs` and
  `42-react-three-fiber`, and lip sync is only claimed when real speech output exists.
- **AI companion**: no skill was installed because the product has no real AI yet
  (`src/utils/companionEngine.ts` is keyword matching; there is no `fetch` in `src`). Installing an
  AI-UI skill before a secure server-side proxy exists would encourage a fake feature.

---

## 3. Rejected candidates and why

| Candidate | Reason rejected |
|---|---|
| `threejs-fundamentals`, `threejs-geometry`, `threejs-lighting`, `threejs-materials`, `threejs-loaders`, `threejs-animation`, `threejs-interaction`, `threejs-postprocessing`, `threejs-shaders`, `threejs-textures` | These slugs from the master list were **not found** in the verified source trees. Their guidance is already covered by `41-threejs`, `43-drei` and `44-webgl`. |
| `r3f-best-practices`, `three-best-practices` | Not found in the verified trees. |
| `uiskills`, `shader-for-interfaces` | Not found in the verified trees. |
| `ui-ux-pro-max`, `find-skills`, `polish`, `critique`, `design-review` | Not verified in this workspace; the installed UI/UX set already covers the need. |
| `gsap`, `gsap-scrolltrigger`, `lenis`, `lottie` | The project does not depend on any of them; adding a library merely because it is popular is forbidden by the skills' own contracts. Revisit only if a scene needs a timeline GSAP alone can deliver. |
| `mixamo`, `readyplayerme`, `vrm`, `motion-capture` | No verified skill exists, and no avatar asset pipeline, consent or license review has happened yet. |
| `pwa`, `ai-sdk`, `rag`, `speech-to-text`, `text-to-speech` | Not needed for the first 3D milestone; each adds a real capability and a real privacy surface. Revisit with a backend design. |
| MengTo `threejs` | The JustineBijuPaul `41-threejs` skill is verified, MIT and part of the same curated set, so the second copy would be a duplicate. |

**No duplicate was installed.** A skill whose guidance is already covered by an installed skill is not
installed again under a second name.

---

## 4. Verified source facts

- `anthropics/skills`: 204,642 stars, pushed 2026-12-04, `frontend-design` and `webapp-testing`
  `SKILL.md` files fetched and read; MIT/Anthropic license terms stated in `LICENSE.txt`.
- `JustineBijuPaul/frontend-ai-skills`: license **MIT** (verified in `LICENSE`), 13 stars, 2 forks,
  last push 2026-09-04, tree inspected through the GitHub API; all 20 downloaded `SKILL.md` files read.
- Neither repository is archived; both are public.
- The project's `package.json` (verified) has no `three`, `@react-three/fiber`, `@react-three/drei`,
  `vitest`, `@testing-library/*`, `playwright`, `gsap` or `lenis`.
- `@react-three/fiber` 9.8.2 (verified on the npm registry) declares peers
  `react >=19 <19.4`, `three >=0.156`. The project declares `react ^19.0.1`.
- No script from either skill repository was executed. Only `SKILL.md` markdown was imported; the
  installer scripts (`install/install.sh`, `install/install.ps1`) were **not** run.

---

## 5. Security and supply-chain audit of this installation

- **No code executed**: every installed file is a `SKILL.md` markdown document; no shell script, no
  postinstall hook, no dependency was added by the installation.
- **No secret touched**: nothing reads `.env`, `GEMINI_API_KEY`, or any token.
- **Known gap**: the project still has **no `package-lock.json`** and CI runs `npm install`, so installed
  package versions are not pinned. Phase 1 of the transformation must switch the workflow to `npm ci` with
  a committed lockfile; until then every build is a supply-chain risk.
- **Application source unchanged** by installing skills: the only files this installation added are
  `.claude/skills/`, `RAVANPLUS_SKILLS_INDEX.md` and `AGENTS.md`. Product work (the 3D sanctuary,
  the CI repair) is separate and lives on `feat/immersive-3d`.

---

## 6. Activation policy

The coding agent follows `AGENTS.md` at the repository root:

1. Identify the task category (3D, animation, UI/UX, mobile, security, testing, orchestration).
2. Open **only** the matching `SKILL.md` files listed above.
3. Read them fully before editing.
4. Resolve a conflict in this order: project requirements → security and privacy → accessibility →
   existing architecture → skill advice.
5. Do not load every skill into every task; a router (`70-frontend-skill-router`) exists for that reason.
6. After the change: verify with the testing skills, and never claim a check that was not run.
