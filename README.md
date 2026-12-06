<div align="center">

<img src="public/favicon.svg" alt="Frameiea" width="72" height="72" />

# Frameiea

### Lock your story rhythm at `$0` before you draw or burn AI video credits.
**Story First, Drawing Optional · Local-First · No Login · Open AUF v3 · Built for Solo AI Video & Webtoon Directors**

<br />

[![Open Frameiea](https://img.shields.io/badge/LAUNCH_APP-Free_%26_No_Login-2563eb?style=for-the-badge)](https://frameiea.com/)

[![GitHub Stars](https://img.shields.io/github/stars/NickMoong/frameiea?style=flat-square&color=f59e0b)](https://github.com/NickMoong/frameiea/stargazers)
[![Release](https://img.shields.io/github/v/release/NickMoong/frameiea?style=flat-square&color=8b5cf6)](https://github.com/NickMoong/frameiea/releases)
[![CI](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml/badge.svg)](https://github.com/NickMoong/frameiea/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-3b82f6?style=flat-square)](CONTRIBUTING.md)

**English** · [한국어](docs/i18n/README.ko.md) · [日本語](docs/i18n/README.ja.md) · [简体中文](docs/i18n/README.zh-CN.md) · [Español](docs/i18n/README.es.md)

[Why Frameiea](#-why-frameiea-alongside-claude--runway-mcp) · [How It Works](#-how-it-works) · [3 Views](#-3-views) · [5 Formats](#-5-formats) · [MCP & Agents](#-zero-server-remix--multi-mcp-agent-hub-claude--runway--antigravity) · [For Developers](#-for-developers)

<br />

<a href="https://frameiea.com/">
  <img src="docs/screenshots/demo.gif" alt="Frameiea Studio Demo — Canvas, Board, Scroll, Formats & Export" width="100%" />
</a>

<sub><i>Click to launch instantly. Your scripts and images stay private on your device.</i></sub>

</div>

---

> **"Story First, Drawing Optional. Lock the Rhythm at `$0` — Own Your Files Forever."** — [Read our philosophy](PHILOSOPHY.md)

Frameiea is a calm, local-first **Director's Desk** built for story-first solo creators—**AI video filmmakers** and **webtoon / shorts storytellers**. Paste a script, feel and tune your cut rhythm in a live **TTS + BGM animatic at `$0`**, then optionally capture local sketches or AI video takes (`Runway`, `Veo`, `Kling`, `ComfyUI`, or MCP), compare A/B takes, and ship open files (`.otio`, Webtoon PNGs, WebM, `.aufz`). Offline-ready in **5 languages (`EN · KO · JA · ZH · ES`)**, with zero login walls.

---

## 🎯 Why Frameiea Alongside Claude + Runway MCP?

AI agents like **Claude + Runway MCP** make generating individual clips effortless — but chat windows are **linear text scrolls**, every render burns credits, and cloud output URLs expire in 24 hours. **Frameiea is the local-first Director's Desk that sits before and after your AI generators:**

| What Chat + Video MCP Alone Misses | What Frameiea Adds (`$0`, Local-First) |
| :--- | :--- |
| **Burning credits on untested pacing** | Block cuts, dialogue, and 3s hooks with **TTS/BGM animatic playback** *before* rendering a single video |
| **1D chat scroll across 12+ cuts** | Spatial **Canvas**, card **Board**, and mobile **Webtoon Scroll** views + **Side-by-Side A/B Video Take Compare** |
| **24h expiring links & single-vendor lock-in** | Unpacked local folder (`board.auf.json` + `assets/`) saves remote clips permanently via `attach_cut_media` (`mediaUrl`), mixes Runway + Veo + Kling per cut, and exports `.otio` to DaVinci/Premiere |

---

## ⚡ How It Works

| Step | What you do | What you get |
| :---: | :--- | :--- |
| **1. Block** | Paste a script or add cuts one by one | Auto-splits dialogue, narration, and SFX into structured cuts, timing beats & speech bubbles |
| **2. Pre-Viz** | Drop references, framing stamps, or quick sketches | Synced **Canvas**, **Board**, and **Webtoon Scroll** views + live **TTS/BGM animatic** to lock pacing at `$0` |
| **3. Render & Ship** | Pair with **Claude + Runway/Veo/Kling MCP** or export directly | Local video take capture, **A/B take review**, **OpenTimelineIO (`.otio`)**, **WebM Animatic**, **Remixable PNG**, **Webtoon Sliced PNGs**, **PDF**, **`.srt`**, **Shotlists** & **6-Engine AI Video Packs** |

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

## 🔗 Zero-Server Remix & Multi-MCP Agent Hub (Claude + Runway + Antigravity)

- **Closed-Loop Multi-MCP (`Frameiea MCP` + `Runway MCP` / `Veo` / `ComfyUI`):** Connect zero-dependency [`mcp/server.mjs`](mcp/README.md) (`10` tools + `3` workflow prompts) alongside **Runway Creative MCP** in Claude Desktop, Claude Code, Cursor, or Antigravity:
  > **Plan `board.auf.json` → Verify Animatic in Frameiea → `compile_ai_video_manifest` → Render via Runway MCP / Veo / Kling → Permanently capture expiring 24h URLs into `assets/` via `attach_cut_media` (`mediaUrl`) → Compare A/B Video Takes → Export `.otio` to DaVinci/Premiere**
- **Remixable PNGs (ComfyUI-style):** Export a single **Remixable Storyboard Sheet PNG** (or Webtoon/Cut PNG ZIP). The full `.auf.json` storyboard is embedded inside the PNG metadata—drag any Frameiea PNG back into the browser to preview, play, and remix it instantly.
- **Read-Only Animatic Share Links (`#share=`):** Share compressed, zero-backend URLs. Recipients can play the animatic, inspect cuts, and click **Open & Remix** without overwriting their local workspace.

```bash
# Claude Code (installs Frameiea MCP + Storyboard & 6-Engine AI Video skills)
/plugin install frameiea --marketplace NickMoong/frameiea

# Optional: pair with Runway Creative MCP in Claude Code for closed-loop rendering
claude mcp add --transport http runway https://mcp.runwayml.com/mcp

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
| **Core & Verification** | `zod`, `jszip`, `vitest`, `@playwright/test` | AUF v3 (`auf/3.0`) validation, format projections, OTIO/PSD/FDX adapters & E2E tests |

```bash
npm run typecheck   # TypeScript strict check
npm test            # Vitest unit tests
npm run build       # Production static bundle (dist/)
npm run test:e2e    # Playwright E2E tests
```

- **Open Standard:** Projects import/export as lossless **AUF v3 (`auf/3.0`, AUF v2 backward-compatible)** ([spec](docs/AUF_V3_SPEC.md)) — portable, vendor-neutral JSON + `assets/` folders or `.aufz` archives for any storyboard, NLE, or AI agent pipeline.
- **Deployment:** Static builds (`dist/`) auto-deploy to GitHub Pages via `.github/workflows/deploy.yml`.

</details>

---

## 📚 Docs & License

Released under the [MIT License](LICENSE). Bug reports, feature ideas, and pull requests are welcome!

[Docs & Structure](docs/README.md) · [Philosophy](PHILOSOPHY.md) · [Roadmap](docs/ROADMAP.md) · [AUF v3 Spec](docs/AUF_V3_SPEC.md) · [MCP Guide](mcp/README.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)
