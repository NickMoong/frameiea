<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

**Open-source, local-first multi-format storyboard & webtoon studio in your browser.**  
*Story First, Drawing Optional.* — Write beats, project across 5 production formats, frame cuts without drawing skills, and export production deliverables with zero install or login.

[![Live Demo](https://img.shields.io/badge/Demo-Try_Live-6366f1?style=for-the-badge)](https://nickmoong.github.io/frameiea/)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg?style=for-the-badge)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-3b82f6?style=for-the-badge)](CONTRIBUTING.md)

[Philosophy](PHILOSOPHY.md) · [Multi-Format Pipeline](#-multi-format-pipeline) · [Features](#-core-features) · [Tech Stack](#-tech-stack) · [Shortcuts](#-keyboard-shortcuts) · [Quick Start](#-quick-start) · [한국어](README.ko.md)

<br />

<img src="docs/screenshots/board.png" alt="Frameiea 3-Pane Studio Board Mode" width="100%" />

</div>

---

## ✨ Overview

> **"Story First, Drawing Optional."** — Read the [Frameiea Philosophy](PHILOSOPHY.md).

Most storyboard and webtoon tools expect drawing skill upfront. Frameiea puts **story structure, dramatic pacing, and format projection** first—with Excalidraw-inspired zero-ceremony convenience, 100% browser-local persistence (IndexedDB), 40-step Undo/Redo, and full **AUF v2 (`.auf.json`)** compatibility.

| Mode | Purpose | Core Interaction |
| :--- | :--- | :--- |
| **Canvas** | Spatial scene & beat graph | Freeform drag, sequence flow edges, Auto-Arrange Grid, `Space`-hold pan, double-click to Focus Stage |
| **Board** | Cut sequencing & scripting | `@dnd-kit` drag-handle reorder, Story Beat cards, aspect-preserving frames, split/merge & duplicate |
| **Scroll** | Webtoon & vertical strip | `390 / 560 / 720px` strip, `1280px` slice seam markers, direct vertical gutter dragging, dark/light paper |

### 📸 Mode Previews

| Canvas Mode (Flow Graph) | Scroll Mode (`390px` Strip & Seam Audit) |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |

---

## 🧩 Multi-Format Pipeline

One story document projects non-destructively into **5 production formats** without overwriting your underlying story:

- **5 Format Projections & Diagnostics**: Switch live between **Webtoon (`3:4`)**, **Film (`16:9`)**, **Shorts / Reels (`9:16`)**, **SNS Carousel (`1:1`)**, and **Animation (`4:3`)**—complete with live **Format Audit** checks (Webtoon `1280px` slice-seam collisions, Shorts 3s hook & `<=60s` runtime + HUD safe zone, SNS `1/N` slide density, Film shot variety).
- **Distraction-Free Cut Focus Stage (`E` / `Enter`)**: Deep-edit a single beat with narrative, dialogue, narration, SFX, framing stamps, sketches, overlays, **Split Beat**, and **Merge Next**.
- **Script → Cuts Local Splitter**: Paste novels, webtoon scripts, or screenplays (`[CU]`, `[2.5s]`, `"dialogue"`, `Narration:`, `SFX:`) to auto-split into structured beats and bubbles offline.
- **Animatic Player**: Play back your story using per-cut durations (`0.5x / 1x / 1.5x`, loop, keyboard navigation).
- **Rich Production & AI Exports**:
  - **Visuals**: Format-aware PNG ZIP (`1280px`), Webtoon Sliced PNG ZIP (`800px` / `1600px`), Print / PDF
  - **Production Docs**: Timed `.srt` Subtitles, SNS Carousel Caption Pack, Markdown Shotlist (`.md`), UTF-8 BOM CSV (`.csv`), `.auf.json`
  - **AI Continuity Handoff**: Project-wide **Style Bible** + **Character Anchors** + per-cut Refs packaged for **Midjourney**, **Kling Video**, **Runway**, **Google Veo**, and **ComfyUI JSON**

---

## 🚀 Core Features

- **Excalidraw-Style Ergonomics**: Dedicated **Frame / Stamp (`F`)** tool (4 composition stamps + 4 framing guides including Center Cross & Shorts Safe Area), **Sketch (`B`)** (`perfect-freehand` pen, arrow, box, eraser), **Bubble / Caption (`T`)** (speech, narration, subtitle, note), and **Tool Lock (`Lock`)**.
- **Story Arc & Progressive Fidelity**: Proportional `Intro / Event / Tension / Climax` Story Arc bar, collapsible left **Story Outline** rail (`[`), tabbed right **Cut Inspector** (`]`), previous-cut **Onion Skinning**, and multi-take image switcher (`T1`, `T2`, ...).
- **Zero-Friction Assets & Bilingual UI**: `Ctrl/Cmd + V` clipboard image paste, filename-matched multi-image drop (`cut_01.png`), `Ctrl/Cmd + K` Command Palette, and instant **`EN / KO`** language switching.
- **AUF v2 Interop**: Lossless `.auf.json` round-trip preserving external metadata for [Aether AI](https://nickmoong.com).

---

## 🛠 Tech Stack

<div align="center">

![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)

</div>

| Layer | Libraries | Role |
| :--- | :--- | :--- |
| **UI & Studio Shell** | `react`, `tailwindcss`, `lucide-react` | 3-pane studio layout, Cut Focus Stage, EN/KO i18n, dark theme |
| **Canvas & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | Infinite beat graph & smooth card reordering |
| **Sketching** | `perfect-freehand` | Variable-width SVG strokes, stamps, arrows & boxes |
| **State & Storage** | `zustand`, `idb-keyval` | Multi-project IndexedDB workspace & 40-step Undo/Redo |
| **Core & Verification** | `zod`, `jszip`, `vitest`, `@playwright/test` | AUF v2 validation, format projections, ZIP/SRT/CSV/MD exports & E2E tests |

---

## ⌨️ Keyboard Shortcuts

| Key | Action | Key | Action |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | Quick Command Palette | `Ctrl/Cmd + Z` | Undo |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | Redo |
| `[ / ]` | Toggle Story Outline / Inspector | `Ctrl/Cmd + V` | Paste clipboard image |
| `E` / `Enter` | Open Cut Focus Stage | `J / K` | Next / Previous cut |
| `V / H / Space` | Select / Pan / Hold pan | `C / F / B / T` | Add cut / Frame / Sketch / Bubble |
| `Delete` / `Backspace` | Delete selected overlay | `?` | Shortcut cheatsheet |

---

## 📦 Quick Start

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

### Test, Typecheck & Build

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Outputs a static bundle to `dist/` (`base: './'`) and auto-deploys to **GitHub Pages** via `.github/workflows/deploy.yml`.

---

## License

Released under the [MIT License](LICENSE).
