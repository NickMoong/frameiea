# Contributing to Frameiea

Welcome! Whether you are a storyteller sharing feedback or a developer submitting code, we're glad you're here.

---

## No Coding Required

- **Report a bug**: Open a [Bug Report](https://github.com/NickMoong/frameiea/issues/new?template=bug_report.yml) with what happened and which browser you used.
- **Suggest an idea**: Open a [Feature Request](https://github.com/NickMoong/frameiea/issues/new?template=feature_request.yml) and tell us what workflow it helps. Check [PHILOSOPHY.md](PHILOSOPHY.md) to see what fits Frameiea's vision.
- **Improve docs or translations**: Clearer wording, typo fixes, and English/Korean translation updates are always welcome.

---

## Submitting a Pull Request

### 1. Local Setup

Requires **Node.js `>= 20`** recommended (`>= 18.0.0` minimum), **npm**, and **Git**.

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

This starts the local app at `http://localhost:5173`.

### 2. Verify Your Changes

Run these checks before opening a PR:

```bash
npm run typecheck   # TypeScript check (tsc --noEmit)
npm test            # Unit tests (vitest run)
npm run build       # Production build (tsc -b && vite build)
npm run test:e2e    # Playwright E2E tests (run npm run build first)
```

> **First time running E2E tests?** Install Chromium once with `npx playwright install chromium`.

### 3. Open a Focused PR

- Keep each PR focused on one fix, feature, or doc improvement.
- Add or update tests (`tests/unit/` for core/store logic, `tests/e2e/` for key user flows).
- Include a screenshot or short clip for UI changes.

---

## Project Layout

| Directory | Responsibility |
| --- | --- |
| `src/core/` | Pure story logic (no React/DOM): AUF v2 schema (`schema.ts`), document ops (`ops.ts`), format projections (`formats.ts`), script import, story arc, stamps, and handoff. |
| `src/adapters/` | Browser storage (`browserStorage.ts` via IndexedDB) and client-side exports (`browserExport.ts`: `.auf.json`, PNG/ZIP, PDF, `.srt`, CSV, Markdown). |
| `src/store/` | Zustand workspace state (`useFrameieaStore.ts`), undo/redo history, active view/tool, and debounced saves. |
| `src/components/` | Studio UI (`TopBar`, `StoryRail`, `BoardMode`, `CanvasMode`, `ScrollMode`, modals, and inspector). |
| `src/i18n/` | Localization (`index.ts`, `useT.ts`) with `EN_MESSAGES` and `KO_MESSAGES`. |

---

## Key Guidelines

- **AUF v2 compatibility**: Never introduce breaking changes to `.auf.json` (`formatVersion: 2`) in `src/types/storyboard.ts` or `src/core/schema.ts`. Keep `.passthrough()` on Zod schemas so external metadata round-trips safely, and keep ephemeral UI state out of saved documents. See [docs/AUF_V2_SPEC.md](docs/AUF_V2_SPEC.md).
- **English-first i18n parity**: English (`en`) is the default language, with full Korean (`ko`) parity. Avoid hardcoding user-facing strings in JSX—add new keys to both `EN_MESSAGES` and `KO_MESSAGES` in `src/i18n/index.ts`.

---

## Code of Conduct

All contributors follow our [Code of Conduct](CODE_OF_CONDUCT.md).
