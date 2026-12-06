# Changelog

All notable changes to Frameiea will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [0.1.0] - 2026-12-06

### Added
- **Story-First Multi-Format Studio:** Unified story model projecting seamlessly across 5 production formats—Webtoon (`3:4`), Film/Video (`16:9`), Shorts/Reels (`9:16`), SNS Carousel (`1:1`), and Animation (`4:3`)—with live Format Audit diagnostics.
- **3 Synchronized Workspace Views:** Switch live between **Canvas** (`@xyflow/react`), **Board** (`@dnd-kit`), and **Webtoon Scroll** (`390 / 560 / 720px` mobile widths with `1280px` slice-seam warnings).
- **Cut Focus Stage & Animatic Player:** Dedicated cut editor with framing guides, composition stamps, freehand sketching (`perfect-freehand`), onion skinning, speech/narration overlays, and real-time animatic playback.
- **Script-to-Cuts Auto-Splitting:** Paste prose or screenplays (`"dialogue"`, `Narration:`, `SFX:`, `[CU]`, `[2.5s]`) to generate structured cuts and speech bubbles automatically.
- **AUF v2 Open Standard (`.auf.json`):** Strict Zod-validated `formatVersion: 2` project import/export with `.passthrough()` lossless metadata preservation (`docs/AUF_V2_SPEC.md`).
- **Multi-Format Exports & AI Continuity Packs:** Client-side exports for PNG ZIP, Webtoon Sliced PNG ZIP, Print PDF, `.srt` subtitles, Markdown/CSV shotlists, SNS carousel copy, and Style Bible + Character Anchor prompt packs for Midjourney, Kling, Runway, Google Veo, and ComfyUI.
- **Local-First Multi-Project Persistence:** Automatic IndexedDB storage (`idb-keyval`), 40-step Undo/Redo, and resilient `ErrorBoundary` with emergency JSON workspace backup.
- **English-First Localization (`EN` / `KO`):** Default English UI with instant `EN` / `KO` switching and 100% translation key parity.
- **Open-Source Readiness:** Added `PHILOSOPHY.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `docs/AUF_V2_SPEC.md`, `docs/CUSTOM_DOMAIN.md`, PWA manifest, SEO metadata, and GitHub Issue/PR templates.
