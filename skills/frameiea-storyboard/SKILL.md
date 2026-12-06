---
name: frameiea-storyboard
description: >-
  Create, read, iteratively refine, and export local-first Frameiea AUF v3
  storyboards (`board.auf.json` + `assets/`) and clickable zero-backend
  `https://frameiea.com/#share=...` preview/remix links. Use when the user asks
  to plan a storyboard, webtoon conti, manga name, YouTube Short, TikTok/Reels
  script, commercial film, SNS carousel, or export/conform OpenTimelineIO
  (`.otio`), `.srt`, Fountain, Final Draft (`.fdx`), Obsidian Canvas, or CapCut.
---

# Frameiea Storyboard Skill ("Story First, Drawing Optional")

Use this skill whenever a user wants to plan, inspect, edit, or export a **webtoon, manga name, YouTube Short/Reel, promo film, SNS carousel, or animation storyboard** with **Frameiea** (`https://frameiea.com/`).

For 6-engine AI video prompt compilation, multi-shot bundling, and closed-loop `.mp4` take ingestion (Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, OpenAI Sora), load the companion **`frameiea-ai-video`** skill.

## 1. Choose the Right Format Projection

- `shorts` (`9:16`, 30 fps): keep opening hook cut `<= 3.0s` and total runtime `<= 60s`.
- `webtoon` (`3:4` vertical scroll): break beats for mobile reading rhythm; dialogue converts into speech bubbles.
- `film` (`16:9`, 24 fps): alternate shot sizes (`EWS -> WS -> MS -> MCU -> CU -> ECU`) and purposeful camera moves.
- `sns` (`1:1`, 24 fps): crisp cover hook, 3–5 concise value slides, clear closing CTA.
- `animation` (`4:3`, 24 fps): classic storyboard framing with exact timing cues.

## 2. Lock Style Bible & Character Anchors Once

Always establish consistency metadata upfront before writing cuts:
- `styleBible.visualStyle`: lens, lighting, palette, texture, rendering look.
- `styleBible.negativePrompt`: artifacts to avoid (automatically omitted for positive-only engines).
- `styleBible.genre` and `styleBible.continuityNotes`: wardrobe, props, weather, and lighting continuity.
- `characterAnchors`: named characters/props with concise visual summaries reused across every cut.

## 3. Execute Using Frameiea MCP Tools

When the `frameiea` MCP server is connected, prefer these tools over hand-editing raw JSON:

| Goal | MCP Tool | Key Notes |
| :--- | :--- | :--- |
| Instant browser preview link (no disk file) | `create_storyboard_link` or `script_to_storyboard_link` | Returns clickable `https://frameiea.com/#share=v1...` Read-Only Animatic & Remix URL + `audit` |
| Create / save local synced workspace | `write_storyboard_file` | Pass `filePath: "./storyboard"` with `folderMode: true` to write `storyboard/board.auf.json` compatible with Frameiea browser **Local Folder Sync** |
| Inspect an existing board | `read_storyboard_file` | Token-safe summary (strips inline base64 blobs, verifies `assets/` files on disk, runs Shorts/format audit) |
| Revise a single cut safely | `patch_storyboard_cut` | Non-destructive `update` / `append` / `insert` / `delete` — preserves unrelated cuts, sketches, overlays, and attached takes |
| Attach rendered image or `.mp4` take | `attach_cut_media` | Accepts local `mediaPath` **or** remote `mediaUrl` (e.g. Runway MCP 24h expiring link) — permanently stores SHA-256 `assets/<sha256>.<ext>` (`auf-asset://`) with C2PA provenance |
| Export NLE / script / editor formats | `export_storyboard_format` | Supports `otio`, `srt`, `fountain`, `fdx`, `canvas`, `capcut`, `storyboarder`, `divina`, `auf`; optional `outputPath` writes straight to disk |
| Pull NLE timing edits back | `conform_storyboard_otio` | Conforms cut order & frame durations from edited `.otio` back into `board.auf.json` without losing visuals or Style Bible |

### Fallback Without MCP Server

If the MCP server is not connected, use the zero-dependency Node library or CLI directly:
```bash
node -e "import('./mcp/lib.mjs').then(m => { const doc = m.buildAufDocument({ title: 'My Board', format: 'shorts', cuts: [{ act: 'intro', shotSize: 'CU', durationSec: 2.5, action: 'Opening hook' }] }); console.log(m.encodeFrameieaShareUrl(doc).url); })"
```

## 4. Present & Verify Results

1. Always verify `audit.warnings` (especially Shorts `<= 3.0s` opening hook and `<= 60s` total runtime) and fix or call out any issues.
2. Give the user the clickable **`https://frameiea.com/#share=v1....`** preview/remix link when generated (unless `tooLargeForUrl` is true).
3. When saving locally (`board.auf.json`), tell the user they can open the folder directly in Frameiea via **Open Local Folder** to test pacing with the `$0` TTS/BGM **Animatic Player** before spending AI video credits, compare multi-engine takes in **Focus Stage → A/B Compare**, or export `.otio` to DaVinci/Premiere.
