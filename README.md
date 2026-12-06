# Frameiea

> **Open-source, local-first storyboard & webtoon studio in your browser.**  
> Zero install, zero login — sketch, pace, and export storyboards for AI video, film, shorts, and webtoons.

[English](README.md) · [한국어](README.ko.md)

---

## Why Frameiea?

- **Zero-Onboarding & Local-First**: Open your browser and start storyboarding immediately. Everything auto-saves locally in IndexedDB with multi-project support.
- **Story First, Drawing Optional**: Write action, dialogue, narration, and SFX first—or sketch roughs with `perfect-freehand`, 1-click composition stamps, onion skinning, and rule-of-thirds / shorts safe-area guides.
- **3 Clear Modes (`Canvas | Board | Scroll`)**:
  - **Canvas**: Spatial node board for freeform layout and visual references (`@xyflow/react`).
  - **Board**: Reorderable storyboard cards (`@dnd-kit`) with shot size, camera angle, story arc acts, and speech bubbles.
  - **Scroll**: Mobile-width (`390 / 560 / 720px`) vertical webtoon preview with draggable cut gutters and dark/light surface toggle.
- **Script → Cuts Auto-Splitter**: Paste a novel, webtoon script, or screenplay and split it into structured cuts locally (no API key required).
- **Animatic Player**: Preview pacing and total runtime with speed control (`0.5x / 1x / 1.5x`) and loop playback.
- **AI-Pipeline & Production Exports**:
  - Copy or batch-export prompts for **Midjourney**, **Kling**, **Runway**, **Google Veo**, and **ComfyUI**.
  - Export individual cut **PNG ZIP**, **800px / 1600px** vertical webtoon slices, clean **PDF** printouts, **Markdown / CSV** shotlists, and **AUF v2 (`.auf.json`)**.
- **Bilingual UI (`EN / KO`)**: Instant language toggle in the top bar (defaults to English).
- **AUF v2 (`.auf.json`) Compatible**: Open your `.auf.json` files directly in [Aether AI](https://nickmoong.com) when you need AI script breakdown or character-consistent batch generation.

---

## Quick Start

```bash
npm install
npm run dev
```

### Build & Typecheck

```bash
npm run typecheck
npm run build
```

---

## Keyboard Shortcuts

- `Ctrl/Cmd + K` — Quick Command Palette
- `1 / 2 / 3` — Switch Canvas / Board / Scroll
- `V / H / C / B / T` — Select / Pan / Add Cut / Sketch / Bubble
- `J / K` — Next / Previous Cut
- `Space (Hold)` — Temporary Canvas Pan
- `Ctrl/Cmd + V` — Paste Clipboard Image into Selected Cut
- `?` — Open Shortcuts Guide

---

## License

[MIT](LICENSE)
