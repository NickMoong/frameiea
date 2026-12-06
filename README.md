<div align="center">

<img src="public/favicon.svg" alt="Frameiea logo" width="72" height="72" />

# Frameiea

**Open-source, local-first storyboard & webtoon canvas in your browser.**  
Sketch rough cuts, arrange panels, place speech bubbles, and export print-ready PDFs or sliced webtoon PNGs — with zero installation or login.

[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366f1.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178c6.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646cff.svg)](https://vitejs.dev/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-10b981.svg)](CONTRIBUTING.md)

[Features](#features) · [3 Modes](#3-modes-one-document) · [Shortcuts](#keyboard-shortcuts) · [Quick Start](#quick-start) · [AUF v2 Format](#auf-v2-open-format) · [한국어](README.ko.md)

</div>

---

## Why Frameiea?

Traditional storyboard and webtoon conti tools are either heavy desktop suites locked behind subscriptions, or generic whiteboards that don't understand **cuts, shot sizes, vertical scroll gutters, or AI video/image handoff**.

Frameiea gives creators an **Excalidraw-like instant workspace** built specifically for visual storytelling:

- **Zero-Onboarding & Local-First** — Opens straight into an editable storyboard. Everything auto-saves to your browser's IndexedDB with 40-step Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`).
- **Built for Storytellers & Webtoonists** — Native shot sizes (`EWS`, `WS`, `MS`, `CU`, `ECU`), mobile `390px` vertical scroll preview, per-cut gutter spacing, and `800px` PNG ZIP slicing.
- **Rough Sketch + Inline Bubbles** — Pressure-aware freehand pen, directional arrows, composition boxes, stroke eraser, and draggable inline-editable speech/narration bubbles.
- **AI-Workflow Ready** — One-click prompt formatting for Midjourney and Kling, plus full **AUF v2 (`.auf.json`)** compatibility.

---

## 3 Modes, One Document

Every edit in Frameiea operates on a single, schema-validated `StoryboardDocument` (`AUF v2`):

| Mode | Powered By | Best For |
| :--- | :--- | :--- |
| **Canvas** | `@xyflow/react` | Freeform spatial clustering of cuts & scenes, persistent node positions, double-click to jump into editing, `Space`-hold panning |
| **Board** | `@dnd-kit/sortable` | Reordering cuts with drag handles, duplicating cuts, editing action/dialogue/shot size, dropping reference images, copying AI prompts |
| **Scroll** | Native `390px` Strip | Previewing vertical webtoon pacing, tuning per-cut gutters (`0–240px`), inserting cuts inline, toggling white/dark reader background |

---

## Features

- **Expressive Rough Sketching**: `perfect-freehand` strokes with Pen, Motion Arrow, Composition Box, and Stroke Eraser, plus 4 colors and 3 stroke widths.
- **Inline Speech Bubbles & Narration Boxes**: Click to place, drag to reposition, double-click to edit inline without modal popups, and toggle between speech bubble and narration box.
- **Tool Lock (`Lock`)**: Keep placing bubbles continuously or auto-return to `Select` after a single placement.
- **Instant Asset Input**: Paste images directly from your clipboard (`Ctrl/Cmd + V`) into the selected cut, or drag-and-drop image files and `.auf.json` documents anywhere onto the window.
- **Export Anywhere**:
  - `.auf.json` — Lossless, portable AUF v2 project file
  - `Webtoon PNG ZIP (800px)` — Rendered & sliced cuts packaged via JSZip
  - `Print / PDF` — Clean print stylesheet hiding all editor chrome
- **Light & Dark Theme**: System-aware theme toggle persisted locally.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `V` | Select tool |
| `H` / `Space (Hold)` | Pan tool / Temporary pan |
| `C` | Add new cut |
| `B` | Sketch tool (Pen / Arrow / Box / Eraser) |
| `T` | Speech bubble tool |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Redo |
| `Ctrl/Cmd + V` | Paste clipboard image into selected cut |
| `Delete` / `Backspace` | Delete selected speech bubble |

---

## Quick Start

### Prerequisites

- **Node.js** `>= 18.0.0`

### Local Development

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

### Production Build & Self-Hosting

```bash
npm run typecheck
npm run build
```

The static output is generated in `dist/` with `base: './'`, so you can deploy it directly to **GitHub Pages**, **Vercel**, **Netlify**, or **Cloudflare Pages** without extra path configuration.

---

## Architecture

```text
src/
├── core/          # Pure, framework-agnostic AUF v2 schema (Zod), immutable ops, SVG & handoff formatters
├── adapters/      # Browser IndexedDB persistence (idb-keyval) & ZIP/JSON/Print exporters
├── store/         # Zustand state + 40-step Undo/Redo history & local canvas layout state
└── components/    # CanvasMode, BoardMode, ScrollMode, CutSketchCanvas, CutOverlaysLayer, Toolbars
```

---

## AUF v2 Open Format

Frameiea uses the open **AUF Storyboard v2 (`.auf.json`)** specification validated by [Zod](src/core/schema.ts).  
You can start sketching in Frameiea with zero setup and open the exact same `.auf.json` file in [Aether AI](https://aetherai.kr) when you need automated script-to-cut breakdown or character-consistent AI generation.

---

## Contributing

Contributions, issues, and feature requests are welcome!  
Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a pull request.

## License

Released under the [MIT License](LICENSE).
