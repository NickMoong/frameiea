# Contributing to Frameiea

Thank you for your interest in contributing to Frameiea! Bug reports, feature ideas, documentation improvements, and pull requests are all welcome.

---

## Prerequisites

- **Node.js**: `>= 20` recommended (`20 LTS` or `22 LTS`; minimum supported engine is `>= 18.0.0`)
- **npm**: bundled with Node.js
- **Git**

---

## Local Setup

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

Vite will start a local development server (default `http://localhost:5173`).

---

## Verification Scripts

Before opening a pull request, run the verification suite locally:

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm test            # Vitest unit test suite
npm run build       # TypeScript build + Vite production bundle (dist/)
npm run test:e2e    # Playwright E2E suite (runs against vite preview on port 4173)
```

> **Note:** `npm run test:e2e` serves the built `dist/` bundle via `vite preview`. Always run `npm run build` before `npm run test:e2e`. If running Playwright for the first time, install Chromium with `npx playwright install chromium`.

---

## Architecture Overview

Frameiea separates pure story logic from browser I/O and UI rendering:

- **`src/core/`** — Pure, framework-agnostic domain logic with zero React or DOM dependencies:
  - `schema.ts`: AUF v2 Zod schemas, validation (`parseStoryboardDocument`), and cut/document factories.
  - `ops.ts`: Immutable document operations (add/split/merge/reorder cuts, overlays, candidates, anchors).
  - `formats.ts`: Multi-format projections (`webtoon`, `film`, `shorts`, `sns`, `animation`), `.srt` generation, and live format audit diagnostics.
  - `storyArc.ts`, `scriptImport.ts`, `cellRefs.ts`, `sketchSvg.ts`, `stamps.ts`, `presets.ts`, `handoff.ts`, `dialogue.ts`.
- **`src/adapters/`** — Browser storage and export boundaries:
  - `browserStorage.ts`: IndexedDB persistence via `idb-keyval`, project list indexing, and quota error handling.
  - `browserExport.ts`: Client-side file downloads (`.auf.json`, PNG/Webtoon sliced ZIP via `jszip`, print PDF, `.srt`, CSV, Markdown, AI continuity packs).
- **`src/store/`** — Zustand workspace state (`useFrameieaStore.ts`) managing the active document, 40-step undo/redo history, active view/tool, and debounced saves.
- **`src/components/`** — Studio UI components (`TopBar`, `StoryRail`, `CanvasMode`, `BoardMode`, `ScrollMode`, `CutStageModal`, `CutInspector`, `AnimaticModal`, `ExportModal`, `ScriptImportModal`, `CommandPaletteModal`, `ShortcutsModal`, `ErrorBoundary`, etc.).
- **`src/i18n/`** — English-first localization (`index.ts`, `useT.ts`) with `EN_MESSAGES`, `KO_MESSAGES`, `getInitialLang()`, and `saveLang()`.

---

## Key Contribution Rules

### 1. AUF v2 Compatibility
- Never introduce breaking changes to the `.auf.json` (`formatVersion: 2`) schema in `src/types/storyboard.ts` and `src/core/schema.ts`.
- Keep `.passthrough()` intact on all AUF v2 Zod object schemas so unknown metadata from external tools (such as Aether AI) round-trips losslessly. See [docs/AUF_V2_SPEC.md](docs/AUF_V2_SPEC.md) for the full specification.
- Store ephemeral UI-only state (viewport pan/zoom, toolbar tool selection, modal visibility, theme/language) in `useFrameieaStore` or `localStorage`, not inside the persisted AUF v2 document.

### 2. English-First i18n Parity
- Frameiea uses **English (`en`) as the canonical default language** (`getInitialLang()` defaults to `'en'`), with full **Korean (`ko`) parity**.
- Never hardcode user-facing strings directly in JSX components. Add every new UI key to **both** `EN_MESSAGES` and `KO_MESSAGES` in `src/i18n/index.ts`.
- Keep code comments and JSDoc in clear English.

### 3. Focused Pull Requests
- Keep each PR scoped to a single feature, fix, or doc improvement.
- Add unit tests under `tests/unit/` for `src/core/` or store changes, and update E2E tests under `tests/e2e/` when changing core flows.
- Include screenshots or a short recording when modifying UI layouts or interactions.

---

## Code of Conduct

All contributors are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
