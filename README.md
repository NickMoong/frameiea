<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="76" height="76" />

# Frameiea

### Turn your story into a storyboard or webtoon — right in your browser.
**No drawing skills required. No installation. No sign-up. 100% free & private.**

<br />

[![Open Frameiea](https://img.shields.io/badge/LAUNCH_APP-Free_%26_No_Login-6366f1?style=for-the-badge)](https://nickmoong.github.io/frameiea/)

[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](CONTRIBUTING.md)

[How It Works](#-how-it-works-3-simple-steps) · [Who It's For](#-who-is-frameiea-for) · [3 Workspace Views](#-3-ways-to-view-your-story) · [5 Production Formats](#-one-story--5-production-formats) · [For Developers](#-for-developers) · [Open Source & Docs](#-open-source--docs) · **[한국어](README.ko.md)**

<br />

<a href="https://nickmoong.github.io/frameiea/">
  <img src="docs/screenshots/board.png" alt="Frameiea Studio Board Mode" width="100%" />
</a>

<sub><i>Click the image above to open Frameiea instantly in your browser. Everything stays saved on your device.</i></sub>

</div>

---

## 💡 Why Frameiea?

> **"Story First, Drawing Optional."** — [Read our philosophy](PHILOSOPHY.md)

Most storyboard and webtoon tools expect you to draw like an illustrator from cut #1.  
**Frameiea flips that around:** write your scenes and dialogue first, drop in simple framing stamps or reference images, test your pacing like a video, and export ready-to-use files for webtoons, film, Shorts, or AI video tools.

- **Zero friction:** Opens instantly in your browser — no download, no account, no subscription.
- **100% Private & Offline-First:** Your scripts and images never leave your browser (saved locally on your device).
- **English & Korean UI:** Switch between `EN` and `KO` in one click.

---

## ⚡ How It Works (3 Simple Steps)

| Step | What you do | What Frameiea gives you |
| :---: | :--- | :--- |
| **1. Write** | Paste a novel/script or add cuts one by one | Auto-splits text (`"dialogue"`, `Narration:`, `SFX:`, `[CU]`, `[2.5s]`) into structured cuts & speech bubbles |
| **2. Frame** | Drop images (`Ctrl+V`), use composition stamps, or sketch lightly | Switch live between **Canvas**, **Board**, and **Webtoon Scroll** — plus play back timing with the built-in **Animatic Player** |
| **3. Export** | Pick your target format and export in one click | **Webtoon Sliced PNGs**, **PDF**, **`.srt` Subtitles**, **Shotlists (CSV/MD)**, or **AI Video Prompts** (Midjourney, Kling, Runway, Veo, ComfyUI) |

---

## 🎯 Who Is Frameiea For?

- **Webtoon & Comic Writers:** Plan vertical scroll pacing, check `1280px` slice seams before drawing, and export sliced PNGs.
- **YouTube Shorts / Reels Creators:** Check your 3-second hook, `<= 60s` runtime, and HUD safe zones automatically.
- **Indie Filmmakers & Animators:** Organize shotlists, preview cut timing in the Animatic Player, and export `.srt` subtitles or print-ready PDFs.
- **AI Video / Image Creators:** Keep character & style consistency across cuts with a project **Style Bible**, **Character Anchors**, and multi-take image comparisons (`T1`, `T2`).

---

## 🖼 3 Ways to View Your Story

Work on the **same story** from whichever angle feels natural — changes stay synced across all three views:

| Canvas Mode *(Spatial Flow)* | Scroll Mode *(Webtoon Vertical Preview)* |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |
| Arrange scenes freely, connect story flow, and see the big picture. | Preview `390 / 560 / 720px` mobile widths with `1280px` slice seam warnings. |

- **Board Mode** *(top hero screenshot)*: Clean card grid for fast drag-and-drop cut ordering, writing dialogue, and splitting/merging beats.
- **Cut Focus Stage (`E` or `Enter`)**: Double-click any cut for a distraction-free workspace with composition stamps, framing guides, onion skinning, speech bubbles, and freehand sketching.

---

## 🧩 One Story → 5 Production Formats

Write your story once, then switch formats anytime without losing your work. Frameiea's live **Format Audit** checks real-world production issues automatically:

| Format | Aspect Ratio | Built-in Live Checks |
| :--- | :---: | :--- |
| **Webtoon** | `3:4` | `1280px` vertical slice-seam collision warnings |
| **Film / Video** | `16:9` | Shot variety & pacing balance |
| **Shorts / Reels** | `9:16` | 3-second hook, `<= 60s` runtime, and mobile HUD safe-zone guide |
| **SNS Carousel** | `1:1` | Slide text density & `1/N` card flow |
| **Animation** | `4:3` | Classic storyboard framing & animatic timing |

---

## 📦 Export Everything You Need

- **Images & Print:** Format-aware PNG ZIP (`1280px`), Webtoon Sliced PNG ZIP (`800px` / `1600px`), Clean PDF Print
- **Production Docs:** Timed `.srt` Subtitles, SNS Carousel Caption Pack, Markdown Shotlist (`.md`), Excel-ready CSV (`.csv`)
- **AI Continuity Packs:** Ready-to-use prompts & JSON with Style Bible + Character Anchors for **Midjourney**, **Kling**, **Runway**, **Google Veo**, and **ComfyUI**
- **Open Standard File:** Lossless **AUF v2 (`.auf.json`)** project import/export (compatible with [Aether AI](https://nickmoong.com))

---

## ⌨️ Keyboard Shortcuts

<details>
<summary><b>Click to expand shortcut cheatsheet</b> (press <code>?</code> anytime inside the app)</summary>

<br />

| Key | Action | Key | Action |
| :--- | :--- | :--- | :--- |
| `Ctrl/Cmd + K` | Command Palette | `Ctrl/Cmd + Z` | Undo (40 steps) |
| `1 / 2 / 3` | Canvas / Board / Scroll | `Ctrl/Cmd + Shift + Z` | Redo |
| `[ / ]` | Toggle Story Outline / Inspector | `Ctrl/Cmd + V` | Paste clipboard image |
| `E` / `Enter` | Open Cut Focus Stage | `J / K` | Next / Previous cut |
| `V / H / Space` | Select / Pan / Hold Pan | `C / F / B / T` | Add Cut / Frame / Sketch / Bubble |
| `Delete` / `Backspace` | Delete selected overlay | `?` | Shortcut cheatsheet |

</details>

---

## 🛠 For Developers

Want to run Frameiea locally, self-host it, or contribute?

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

<details>
<summary><b>Tech Stack, Scripts & Architecture</b></summary>

<br />

![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=flat-square)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=flat-square&logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)

| Layer | Libraries | Role |
| :--- | :--- | :--- |
| **UI & Studio Shell** | `react`, `tailwindcss`, `lucide-react` | 3-pane studio layout, Cut Focus Stage, EN/KO i18n |
| **Canvas & DnD** | `@xyflow/react`, `@dnd-kit/sortable` | Spatial beat graph & drag-and-drop card reordering |
| **Sketching** | `perfect-freehand` | Variable-width SVG strokes, stamps, arrows & boxes |
| **State & Storage** | `zustand`, `idb-keyval` | Multi-project IndexedDB persistence & 40-step Undo/Redo |
| **Core & Verification** | `zod`, `jszip`, `vitest`, `@playwright/test` | AUF v2 validation, format projections, exports & E2E tests |

```bash
npm run typecheck   # TypeScript strict check
npm test            # Vitest unit tests
npm run build       # Production static bundle (dist/)
npm run test:e2e    # Playwright E2E tests
```

Static builds (`dist/`) auto-deploy to **GitHub Pages** via `.github/workflows/deploy.yml`.

</details>

---

## 📚 Open Source & Docs

Bug reports, feature ideas, and pull requests are welcome! Frameiea is released under the [MIT License](LICENSE).

| Document | Purpose |
| :--- | :--- |
| [PHILOSOPHY.md](PHILOSOPHY.md) | **"Story First, Drawing Optional."** Design principles and feature filter |
| [docs/AUF_V2_SPEC.md](docs/AUF_V2_SPEC.md) | Open **AUF v2 (`.auf.json`)** data schema, types, and passthrough guarantees |
| [docs/CUSTOM_DOMAIN.md](docs/CUSTOM_DOMAIN.md) | Connecting a custom domain and HTTPS to GitHub Pages |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Local setup, architecture overview, AUF v2 & EN/KO i18n rules |
| [CHANGELOG.md](CHANGELOG.md) | Release history and notable updates |
| [SECURITY.md](SECURITY.md) | 100% local-first privacy architecture & private vulnerability reporting |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | Community standards and Contributor Covenant |
