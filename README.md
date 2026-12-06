<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

**Open-source, local-first multi-format storyboard & webtoon studio in your browser.**  
*Story First, Drawing Optional.* — Sketch cuts, structure story arcs, split scripts into panels, compare AI takes, and export anywhere. Zero install, zero login.

[![Live Demo](https://img.shields.io/badge/Demo-Try_Live-6366f1?style=for-the-badge)](https://nickmoong.github.io/frameiea/)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg?style=for-the-badge)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)

[Philosophy](PHILOSOPHY.md) · [Features](#-core-features) · [Multi-Format Pipeline](#-multi-format-pipeline) · [Shortcuts](#-keyboard-shortcuts) · [Quick Start](#-quick-start) · [한국어](README.ko.md)

<br />

<img src="docs/screenshots/board.png" alt="Frameiea Board Mode" width="100%" />

</div>

---

## ✨ Overview

> **"Story First, Drawing Optional."** — Read the full [Frameiea Philosophy](PHILOSOPHY.md).

Frameiea brings **Excalidraw-like instant speed** to **multi-format storyboarding, webtoon conti, and AI video pre-production**.  
Every project auto-saves locally in IndexedDB with 40-step Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`) and uses the open **AUF v2 (`.auf.json`)** format.

| Mode | Purpose | Core Interaction |
| :--- | :--- | :--- |
| **Canvas** | Spatial scene clustering | Free drag & persist cut positions, `Space`-hold pan, double-click to edit |
| **Board** | Cut sequencing & scripting | Drag-handle reorder, Story Beat cards, adaptive aspect frames, AI prompt copy |
| **Scroll** | Webtoon & vertical strip | `390px` strip, direct gutter dragging (`0–240px`), inline cut insert, white/dark bg |

### 📸 Mode Previews

| Canvas Mode | Scroll Mode (`390px` Webtoon Strip) |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |

---

## 🧩 Multi-Format Pipeline

Frameiea is built as a **format-agnostic foundation** — start from text, images, or rough sketches, and export to any production pipeline:

1. **5 Format Presets & Multi-Project Workspace** — Spin up `Webtoon (3:4)`, `Film (16:9)`, `Shorts / Reels (9:16)`, `SNS / Carousel (1:1)`, or `Animation (4:3)` projects stored locally in IndexedDB.
2. **Script-to-Cuts Local Parser** — Paste a script or story outline (`[CU]`, `[2.5s]`, `"dialogue"`, `나레이션:`, `효과음:`) and auto-split it into structured cuts + speech bubbles offline with zero API keys.
3. **Right Cut Inspector & Take Switcher** — Edit shot size, camera angle, camera move, duration, aspect ratio, narration/SFX, and switch between multiple uploaded image **Takes** (`T1`, `T2`, ...) per cut.
4. **Animatic Player** — Play back cuts sequentially using each cut's duration (`0.5x` / `1x` / `1.5x`, loop, keyboard navigation).
5. **Multi-Format Export Hub**:
   - **Visuals**: Individual Cut PNG ZIP (`1280px`), Webtoon Sliced ZIP (`800px` / `1600px`), Print / PDF
   - **Production Docs**: Markdown Shotlist (`.md`), UTF-8 CSV Shotlist (`.csv`), `.auf.json`
   - **AI Batch Export**: `Midjourney`, `Kling Video`, `Runway Gen-3/4`, `Google Veo`, and `ComfyUI JSON`

---

## 🚀 Core Features

- **Story Arc Bar & Beat Cards** — Tag cuts by dramatic act (`Intro / Event / Tension / Climax`), monitor total runtime, and play text-only Story Beat cards before drawing a single line.
- **Directing Assists (No Art Skill Needed)** — Rule-of-thirds & Shorts Safe Area guides, previous-cut Onion Skinning, and 1-click composition stamps (`Bust`, `Two-Shot`, `Full Body`, `Focus Lines`).
- **Rough Sketching & Inline Bubbles** — Pressure-aware freehand pen, motion arrows, boxes, stroke eraser, draggable inline-editable bubbles, and `Lock` for continuous placement.
- **Zero-Friction Keyboard Flow** — `Ctrl/Cmd + K` command palette, `J / K` cut navigation, `1 / 2 / 3` mode switching, and `?` shortcut cheatsheet.
- **Instant Assets & Smart Drop** — `Ctrl/Cmd + V` clipboard image paste, plus multi-image drag-and-drop with automatic filename-to-cut matching (`cut_01.png`, `02.png`, etc.).
- **Light & Dark Mode** — System-aware theme toggle persisted locally.

---

## 🛠 Tech Stack

<div align="center">

![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white)

</div>

| Layer | Libraries | Role |
| :--- | :--- | :--- |
| **UI & Styling** | `react`, `tailwindcss`, `lucide-react` | Responsive 3-mode studio, Cut Inspector & dark theme |
| **Canvas & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | Infinite node canvas & card reordering |
| **Sketching** | `perfect-freehand` | Variable-width SVG strokes, arrows & boxes |
| **State & Storage** | `zustand`, `idb-keyval` | Multi-project IndexedDB workspace & 40-step Undo/Redo |
| **Schema & Export** | `zod`, `jszip` | AUF v2 validation, PNG ZIP slicing & MD/CSV/AI exporters |

---

## ⌨️ Keyboard Shortcuts

| Key | Action | Key | Action |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | Command palette | `Ctrl/Cmd + Z` | Undo |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | Redo |
| `J / K` | Next / Previous cut | `Ctrl/Cmd + V` | Paste image to cut |
| `V / H / Space` | Select / Pan / Hold pan | `Delete` / `Backspace` | Delete selected bubble |
| `C / B / T` | Add cut / Sketch / Bubble | `?` | Shortcut cheatsheet |

---

## 📦 Quick Start

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

### Build & Deploy

```bash
npm run typecheck && npm run build
```

Outputs a portable static bundle to `dist/` (`base: './'`) — auto-deployed to **GitHub Pages** via `.github/workflows/deploy.yml`, or deployable directly to **Vercel**, **Netlify**, or **Cloudflare Pages**.

---

## 📁 Project Structure

```text
frameiea/
├── public/favicon.svg          # App icon
├── src/
│   ├── core/                   # AUF v2 schema (Zod), presets, script parser, ops, handoff formatters
│   ├── adapters/               # Multi-project IndexedDB storage & PNG/MD/CSV/AI/JSON exporters
│   ├── store/                  # Zustand store (projects, Undo/Redo, inspector, canvas state)
│   └── components/             # Canvas/Board/Scroll modes, CutInspector, Animatic, Script & Export modals
└── .github/workflows/          # CI (typecheck + build) & GitHub Pages deployment
```

---

## 🤝 Contributing & License

- **AUF v2 Interop**: Compatible with [Aether AI](https://aetherai.kr) and external AI tools (Midjourney, Kling, Runway, Veo, ComfyUI).
- **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **License**: [MIT](LICENSE)
