# AGENTS.md — RavanPlus agent rules

This file is the contract for any coding agent working in this repository. Read it before every task.

## 1. Before you implement anything

1. Read this file and `RAVANPLUS_SKILLS_INDEX.md`.
2. Classify the task with the routing examples below.
3. Read the whole `SKILL.md` of every skill that matches the task, from `.claude/skills/<name>/`.
4. Inspect the files you are about to change, not only the ones you think you know.
5. State which skills you are using, in one line.

## 2. Skill routing

| Task | Skills to read |
|---|---|
| 3D scene, mesh, material, light, GPU budget | `41-threejs`, `42-react-three-fiber`, `44-webgl`, `17-frontend-performance`, `50-motion-accessibility` |
| Any React Three Fiber canvas or frame loop | `42-react-three-fiber`, `41-threejs` |
| Drei helper (camera, controls, environment) | `43-drei`, `42-react-three-fiber` |
| Motion, transition, micro-interaction | `21-animation-fundamentals`, `26-motion-react`, `50-motion-accessibility` |
| New screen or redesign | `08-ui-ux-design`, `frontend-design`, `07-responsive-design`, `09-design-systems`, `11-accessibility` |
| Tokens, typography, color scale | `09-design-systems`, `frontend-design` |
| Mobile, bundle, images, Web Vitals | `17-frontend-performance`, `18-image-optimization`, `44-webgl` |
| Persian/English copy, RTL | `60-internationalization`, `11-accessibility` |
| Storage, keys, user data, dependencies | `16-frontend-security` |
| Architecture, data layer, state | `01-frontend-architecture`, `09-design-systems` |
| Tests, verification, browser checks | `55-frontend-testing`, `webapp-testing` |
| Start of a non-trivial task | `70-frontend-skill-router` |

No skill exists for character rigging, facial animation, lip sync or AI models. Do not invent one;
build with the 3D skills and say plainly what is not implemented.

## 3. Conflict order

When a skill and the project disagree, decide in this order:

1. The user's explicit requirement for this task.
2. Security and privacy of user data.
3. Accessibility (keyboard, screen reader, reduced motion, contrast, 44 px targets).
4. Existing working architecture and public behaviour.
5. The skill's general advice.

## 4. Non-negotiable product rules

- Preserve working features, existing storage keys and the GitHub Pages base path `/Hamid-ravanplus/`.
- Never fabricate AI replies, users, therapists, clinical credentials, community activity or outcomes.
- Never put an API key in the client bundle; any model call goes through a server.
- Mood, journal and check-in data stay local unless the user consents explicitly.
- 3D is progressive: a 2D/accessible fallback when WebGL is missing or reduced motion is on.
- Every feature must work at 360 px and in Persian RTL as well as in English LTR.
- No VR work.

## 5. Quality gates

Run, in this order, and do not skip a failing gate:

```bash
npm ci            # once package-lock.json exists
npm run lint       # tsc --noEmit
npm test           # node:test through tsx
npm run build      # vite build
```

CI (`.github/workflows/deploy.yml`) builds and, on `main`, deploys to GitHub Pages. A change is only
"done" when the workflow is green and the live URL shows it.

Never write `continue-on-error` for a gate that gates a release once it passes. Say what you could not run.

## 6. Definition of done

- The build passes and the tests pass in CI, with a link to the run.
- The live URL shows the change (GitHub Pages, after deploy).
- Accessibility was checked: keyboard order, focus, labels, reduced motion, contrast.
- No new dependency without a stated reason, a verified version and a license.
- The report states what was verified and what was not.
