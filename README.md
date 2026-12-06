<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

### Turn your story into a storyboard or webtoon — right in your browser.
**No drawing skills · No install · No sign-up · 100% free & saved on your device**

<br />

[![Open Frameiea](https://img.shields.io/badge/LAUNCH_APP-Free_%26_No_Login-2563eb?style=for-the-badge)](https://frameiea.com/)

[![GitHub Stars](https://img.shields.io/github/stars/NickMoong/frameiea?style=flat-square&color=f59e0b)](https://github.com/NickMoong/frameiea/stargazers)
[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](CONTRIBUTING.md)

**English** · [한국어](docs/i18n/README.ko.md) · [日本語](docs/i18n/README.ja.md) · [简体中文](docs/i18n/README.zh-CN.md) · [Español](docs/i18n/README.es.md)

[How It Works](#-how-it-works) · [3 Views](#-3-views) · [5 Formats](#-5-formats) · [Shortcuts](#-keyboard-shortcuts) · [For Developers](#-for-developers)

<br />

<a href="https://frameiea.com/">
  <img src="docs/screenshots/demo.gif" alt="Frameiea Studio Demo — Canvas, Board, Scroll, Formats & Export" width="100%" />
</a>

<sub><i>Click to launch instantly. Your scripts and images stay private on your device.</i></sub>

</div>

---

> **"Story First, Drawing Optional."** — [Read our philosophy](PHILOSOPHY.md)

Write your scenes and dialogue first, drop in reference images or simple framing stamps, preview your pacing like a video, and export ready-to-use files for webtoons, Shorts, film, or AI video tools. Works offline in **5 languages (`EN · KO · JA · ZH · ES`)**.

---

## ⚡ How It Works

| Step | What you do | What you get |
| :---: | :--- | :--- |
| **1. Write** | Paste a script or add cuts one by one | Auto-splits dialogue, narration, and SFX into structured cuts & speech bubbles |
| **2. Frame** | Paste images (`Ctrl+V`), drop framing stamps, or sketch lightly | Live **Canvas**, **Board**, and **Webtoon Scroll** views + video-style timing preview |
| **3. Export & Share** | Pick your format and export or share in one click | **Remixable Storyboard PNG** *(drag back to edit)*, **Webtoon Sliced PNGs**, **Zero-Server Share Links**, **PDF**, **`.srt` Subtitles**, **Shotlists**, or **Universal AI Video Packs** (Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, OpenAI Sora, Midjourney, ComfyUI) |

---

## 🖼 3 Views

Switch views anytime — every edit stays in sync across all three:

| Canvas *(Story Flow)* | Scroll *(Webtoon Preview)* |
| :---: | :---: |
| <img src="docs/screenshots/canvas.png" alt="Canvas Mode" width="100%" /> | <img src="docs/screenshots/scroll.png" alt="Scroll Mode" width="100%" /> |
| Arrange scenes freely and connect story beats visually. | Preview mobile widths (`390 / 560 / 720px`) with cut-line warnings. |

- **Board Mode** *(top screenshot)*: Drag-and-drop cards to reorder cuts and edit dialogue fast.
- **Focus Stage (`E` or `Enter`)**: Double-click any cut to add framing stamps, speech bubbles, or light sketches distraction-free.

---

## 🧩 5 Formats

Write your story once, then switch formats anytime. Built-in checks catch common production issues automatically:

| Format | Ratio | Built-in Checks |
| :--- | :---: | :--- |
| **Webtoon** | `3:4` | Warns if text or cuts cross vertical slice lines |
| **Film / Video** | `16:9` | Checks shot variety and pacing balance |
| **Shorts / Reels** | `9:16` | Checks 3-second hook, `<= 60s` length, and on-screen button safe zones |
| **SNS Carousel** | `1:1` | Checks text density and slide flow |
| **Animation** | `4:3` | Classic storyboard framing and timing preview |

*Creating with AI?* Set a shared **Style Guide** and **Character Notes** once to keep every cut consistent across AI image and video tools.

---

## 🔗 Zero-Server Remix & AI Agent Integration (Claude Code + Antigravity)

- **Remixable PNGs (ComfyUI-style):** Export a single **Remixable Storyboard Sheet PNG** (or Webtoon/Cut PNG ZIP). The full `.auf.json` storyboard is embedded inside the PNG metadata—drag any Frameiea PNG back into the browser to preview, play, and remix it instantly.
- **Read-Only Animatic Share Links (`#share=`):** Share compressed, zero-backend URLs. Recipients can play the animatic, inspect cuts, copy AI prompts, and click **Open & Remix** without overwriting their local workspace.
- **Official Claude Code & Antigravity Plugin + Zero-Dependency MCP Server:** Connect your coding or creative agent directly to local `board.auf.json` folders, compile 6-engine AI video manifests (**Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, OpenAI Sora**), attach rendered `.mp4` takes back onto cuts, and export OpenTimelineIO (`.otio`) / `.srt` — see [`mcp/README.md`](mcp/README.md).

```bash
# Claude Code (installs MCP server + Storyboard & 6-Engine AI Video skills)
/plugin install frameiea --marketplace NickMoong/frameiea

# Google Antigravity (installs MCP server + Skills directly from GitHub)
agy plugin install https://github.com/NickMoong/frameiea
```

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

<details>
<summary><b>Local setup, tech stack, scripts & open schema</b></summary>

<br />

```bash
git clone https://github.com/NickMoong/frameiea.git
cd frameiea
npm install
npm run dev
```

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

- **Open Standard:** Projects import/export as lossless **AUF v2 (`.auf.json`)** ([spec](docs/AUF_V2_SPEC.md)) — portable, vendor-neutral JSON for any storyboard or AI pipeline.
- **Deployment:** Static builds (`dist/`) auto-deploy to GitHub Pages via `.github/workflows/deploy.yml`.

</details>

---

## 📚 Docs & License

Released under the [MIT License](LICENSE). Bug reports, feature ideas, and pull requests are welcome!

[Docs & Structure](docs/README.md) · [Philosophy](PHILOSOPHY.md) · [AUF v2 Spec](docs/AUF_V2_SPEC.md) · [Custom Domain](docs/CUSTOM_DOMAIN.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Code of Conduct](CODE_OF_CONDUCT.md)
