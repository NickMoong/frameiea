<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

**Open-source, local-first storyboard & webtoon canvas in your browser.**  
Sketch cuts, place inline speech bubbles, preview vertical webtoon flow, and export — zero install, zero login.

[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366f1.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-10b981.svg)](CONTRIBUTING.md)

[Features](#-features) · [Tech Stack](#-tech-stack) · [Shortcuts](#-keyboard-shortcuts) · [Quick Start](#-quick-start) · [Structure](#-project-structure) · [한국어](README.ko.md)

<br />

<img src="docs/screenshots/board.png" alt="Frameiea Board Mode" width="100%" />

</div>

---

## ✨ Overview

Frameiea brings **Excalidraw-like instant speed** to **storyboarding and webtoon conti workflows**.  
Every edit is stored locally in IndexedDB with 40-step Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`) and saved in the open **AUF v2 (`.auf.json`)** format.

| Mode | Purpose | Core Interaction |
| :--- | :--- | :--- |
| **Canvas** | Spatial scene clustering | Free drag & persist cut positions, `Space`-hold pan, double-click to edit |
| **Board** | Cut sequencing & scripting | Drag-handle reorder, duplicate cuts, action/dialogue/shot size, AI prompt copy |
| **Scroll** | Webtoon vertical preview | `390px` mobile strip, per-cut gutter (`0–240px`), inline cut insert, white/dark bg |

### 📸 Mode Previews

| Canvas Mode | Scroll Mode (`390px` Webtoon Strip) |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |

---

## 🚀 Features

- **Rough Sketching** — Pressure-aware freehand pen, motion arrows, composition boxes, and stroke eraser (`4` colors, `3` widths).
- **Inline Speech Bubbles** — Click to place, drag to move, double-click for inline text editing, toggle bubble ↔ narration box, `Lock` for continuous placement.
- **Instant Assets** — `Ctrl/Cmd + V` clipboard image paste into the selected cut, plus window-wide drag-and-drop for images and `.auf.json` files.
- **Flexible Export** — Portable `.auf.json`, `800px` sliced Webtoon PNG ZIP, and clean Print / PDF layout.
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
| **UI & Styling** | `react`, `tailwindcss`, `lucide-react` | Responsive 3-mode studio & dark theme |
| **Canvas & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | Infinite node canvas & card reordering |
| **Sketching** | `perfect-freehand` | Variable-width SVG strokes, arrows & boxes |
| **State & Storage** | `zustand`, `idb-keyval` | 40-step Undo/Redo & IndexedDB auto-save |
| **Schema & Export** | `zod`, `jszip` | AUF v2 validation & 800px PNG ZIP slicing |

---

## ⌨️ Keyboard Shortcuts

| Key | Action | Key | Action |
| :--- | :--- | :--- | :--- |
| `V` | Select | `Ctrl/Cmd + Z` | Undo |
| `H` / `Space` | Pan / Hold to pan | `Ctrl/Cmd + Shift + Z` | Redo |
| `C` | Add cut | `Ctrl/Cmd + V` | Paste image to cut |
| `B` | Sketch mode | `Delete` / `Backspace` | Delete selected bubble |
| `T` | Bubble mode | | |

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

Outputs a portable static bundle to `dist/` (`base: './'`) — ready for **GitHub Pages**, **Vercel**, **Netlify**, or **Cloudflare Pages**.

---

## 📁 Project Structure

```text
frameiea/
├── public/favicon.svg          # App icon
├── src/
│   ├── core/                   # AUF v2 Zod schema, immutable ops, SVG & prompt formatters
│   ├── adapters/               # IndexedDB storage & JSON / PNG ZIP / Print exporters
│   ├── store/                  # Zustand store (Undo/Redo, toast, tool & canvas state)
│   └── components/             # CanvasMode, BoardMode, ScrollMode, Sketch & Overlay layers
└── .github/workflows/ci.yml    # Automated typecheck & build CI
```

---

## 🤝 Contributing & License

- **AUF v2 Interop**: Compatible with [Aether AI](https://aetherai.kr) and external AI tools (Midjourney, Kling).
- **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **License**: [MIT](LICENSE)
