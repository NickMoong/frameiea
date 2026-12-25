# Changelog

All notable changes to Frameiea will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- **Restore Backup** in the Projects window. It brings back the emergency backup from the error screen, and also reads the JSON backups of v0.2.0. Restoring never overwrites a board: a different version is added as a copy.
- Top bar shows **Not saved** when storage rejects an edit. Saving is retried automatically, and a click retries at once.
- **Undo** button in the message after deleting a cut, scene, take, comment or character anchor, after splitting or merging, and after replacing the board with a sample, template, script or version.
- Script import understands more scripts: unquoted `Name: line`, Korean drama scripts with tabs, English screenplays, numbered cuts (`1컷`, `Cut 2:`) and lists, `NA)` and `E)` lines, captions, and quotes inside prose. The speaker is kept for exports and AI prompts.
- Scene headings such as `S#1. 골목 / 밤` or `INT. ALLEY - NIGHT` become scenes when a script is imported. The place and time go into the AI prompt of every cut in the scene.
- The MCP server splits scripts by the same rules as the app and creates scenes. `subdivide: false` keeps one cut per block, `read_storyboard_file` names the scene of each cut, and Fountain and FDX exports use the real scene headings.
- Script import also reads the shot tags `[FS]`, `[MCU]`, `[OTS]` and `[POV]`.
- Undo and redo on phones, in the bottom toolbar.
- Cuts can be reordered by touch, and with the keyboard (Space, arrow keys, Space). Scenes, projects and versions can be opened with the keyboard.

### Changed
- Script import divides long blocks by speaker, line and sentence instead of only at blank lines. Scripts with shot tags or numbered cuts keep the cuts as written, and "Also split by speaker and sentence" can be turned off.
- Importing a file whose board already exists here in a different version opens it as a copy instead of overwriting the stored board.
- Opening another board while a local folder is linked unlinks the folder first, so the folder keeps its own board.
- Deleting a project also deletes its version snapshots.
- Deleting a project, a version or a library item, clearing AI keys and replacing the vault key ask for confirmation.
- The Projects window lists saved projects first, and only the five latest until "Show all" is pressed.
- Text typed in one go is a single undo step instead of one per letter.
- The cloud window says that the local sandbox is a trial without a real sign-in or backup.
- AI providers show the green dot only once they are ready to use.
- Larger and higher-contrast text, larger touch targets, and Korean line breaks between words.
- Builds use an absolute base path. Set `FRAMEIEA_BASE_PATH` when hosting under a sub-path (see `docs/CUSTOM_DOMAIN.md`).

### Fixed
- A shot size set by an agent or a script that is not in the list, such as MCU, was shown as EWS.
- Share links (`/s/…`) and other nested routes opened a blank page.
- Failed saves were reported as saved.
- Edits made within 250 ms of switching, creating, importing, or deleting a project were lost.
- Deleting a project removed images still used by snapshots or by boards that could not be read.
- One unreadable image kept a whole board from opening, and an unreadable board was silently replaced by a sample.
- The emergency backup left out all images and audio.
- Long webtoon exports produced blank slices.
- Undoing an import could create a false conflict copy.
- Ctrl+C added a cut, and shortcuts did nothing while a Korean or Japanese input was on.
- Enter that only confirmed a Korean, Japanese or Chinese word also submitted the field.
- Selecting text and releasing the mouse outside a window closed it, and a pasted script was lost with it.
- Windows did not take, keep or return the keyboard focus, and covered the messages shown at the bottom.
- The sample board flashed on every start and could be edited before the saved board had loaded.
- Invisible delete buttons in the outline reacted to taps on phones.
- Typing 4.5 into a duration field gave 4.0.
- A window that could not be downloaded replaced the whole studio with the error screen.
- A damaged `board.auf.json` in a linked folder was overwritten by the next save. It is now kept unchanged as `board.unreadable-<time>.auf.json`, and a folder with such a file is not linked.
- A linked folder without sync information could have its board overwritten, and two conflict copies within one second replaced each other.
- An image that was only partly written to a linked folder was never written again.
- Cloud sync reported success although the server had refused an image, an image could not be read, or no server address was set.
- "Migrate Local Boards" did not mention boards that failed or were only queued.
- A cloud error was shown as "queued" while another board was waiting, and the queue could replace a newer synced board by an older one.

---

## [0.2.0] - 2026-12-10

### Added
- **AUF v3 Open Standard:** `.aufz` archive round-trip with an `auf-asset://` AssetStore, published JSON Schema (`docs/schemas/auf-v3.schema.json`), and a standalone `auf` CLI + SDK bundle (`dist-sdk/`).
- **Interchange Adapters:** OpenTimelineIO (`.otio` / `.otioz`) export with non-destructive timing conform, and layered PSD/PSB and OpenRaster (`.ora`) adapters (auto PSB upgrade for webtoons over 30,000px).
- **AI Video Pre-Production Hub:** BYOK AI take generation, A/B take compare, local ComfyUI bridge with C2PA provenance, and Open Community Packs Hub.
- **MCP Server (`frameiea-mcp`):** Agent integration for Claude Code / Antigravity, including remote `mediaUrl` support.
- **Series & Scenes:** Scene hierarchy, Series → New Episode inheritance, Series Asset Library, and non-destructive per-format `formatOverrides`.
- **Review & Collaboration:** Guest pin comments, version snapshots with cut diff, opt-in cloud sync, E2EE short links, zero-backend share links, read-only share viewer with remix, and remixable storyboard sheet PNGs.
- **Animatic:** Audio track and TTS support, upgraded export/animatic rendering.
- **5-Language UI:** EN / KO / JA / ZH / ES app and README localization.
- **Landing & Growth:** Editorial landing page with localized studio previews, 1-click starter templates, SEO landing pages, offline PWA service worker, and privacy-first analytics (GA4 opt-in).
- **Design System:** "Director's Desk" tokens, Pretendard & JetBrains Mono fonts, custom 1.5px storyboard SVG icons, and Ocean Cobalt G-6 branding.

### Changed
- Production hosting migrated to Firebase Hosting (custom domain `frameiea.com`) via GitHub Actions.
- Studio top bar decluttered; secondary tools moved into an overflow menu.
- GitHub Actions upgraded to v7 (`checkout`, `setup-node`, `upload-artifact`) and `deploy-pages` v5.

### Fixed
- CLI media bundling when packing projects with external media.
- `StoryRailProps` type mismatch with `App.tsx` that broke CI.

### Security
- Added HTTP security headers to hosting configuration.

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

---

[Unreleased]: https://github.com/NickMoong/frameiea/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/NickMoong/frameiea/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/NickMoong/frameiea/releases/tag/v0.1.0
