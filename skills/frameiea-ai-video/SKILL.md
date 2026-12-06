---
name: frameiea-ai-video
description: >-
  Compile storyboard cuts into engine-native prompts, multi-shot passes, and
  `auf-ai-video-pack/1.0` execution manifests for Google Veo 3.1, Kling 3.0,
  Seedance 2.5, Hailuo (MiniMax), Runway Gen-4.5, and OpenAI Sora, then ingest
  generated `.mp4`/`.webm`/`.mov` video takes or keyframe images back into a
  local Frameiea storyboard (`board.auf.json` + `assets/`). Use when the user
  wants to turn a storyboard into AI videos, batch-generate shots, switch video
  engines, or assemble AI video clips in Frameiea.
---

# Frameiea 6-Engine AI Video Production Skill

Use this skill to run a closed-loop AI video production pipeline from a Frameiea storyboard across all 6 flagship AI video engines: **Google Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo (MiniMax), Runway Gen-4.5, and OpenAI Sora**.

Consult [references/ai-video-engines.md](./references/ai-video-engines.md) for exact engine syntax rules, duration buckets, aspect ratios, multi-shot caps, and reference token conventions.

## End-to-End Closed Loop

### Step 1: Inspect or Create the Local Board
- If a board already exists on disk (`.auf.json` or folder containing `board.auf.json`), call **`read_storyboard_file`** first to inspect cuts, existing attached media, and Style Bible without flooding context with binary blobs.
- If starting from a new concept or script, call **`write_storyboard_file`** with `folderMode: true` (e.g. `filePath: "./storyboard"`) with a locked `styleBible` and `characterAnchors` so every cut shares visual DNA.

### Step 2: Compile the Engine Execution Manifest
Call **`compile_ai_video_manifest`** with `filePath` and the chosen `engine`:
- `veo_video` (Google Veo 3.1)
- `kling_video` (Kling 3.0)
- `seedance_video` (Seedance 2.5)
- `hailuo_video` (Hailuo / MiniMax)
- `runway_video` (Runway Gen-4.5)
- `sora_video` (OpenAI Sora)

Pass `outputPath` (e.g. `./storyboard/ai-video-manifest.json`) if downstream scripts will read it from disk.

If the user only wants clean text prompts to copy-paste into a web UI, call **`compile_ai_prompts`** with:
- `mode: "paste_ready"` for single-shot per-cut paste blocks
- `mode: "multishot"` for Kling 3.0 / Seedance 2.5 / OpenAI Sora native multi-shot sequences
- `mode: "structured"` for full director breakdown sheets

### Step 3: Check Compatibility Warnings Before Generating
Always read `compatibility.warnings` from the manifest:
- **Aspect ratio adaptation**: e.g. `webtoon` (`3:4`) adapts to `9:16`; `1:1` adapts to `16:9` on Veo 3.1.
- **Duration snapping & extensions**: clips longer than an engine's max clip duration (`needsExtension: true`) need Scene Extend or beat splitting via `patch_storyboard_cut`.
- **Positive-only engines**: Hailuo, Runway Gen-4.5, Seedance 2.5, and Sora omit `negativePrompt` automatically — never manually inject `"no ..."` / `"Negative:"` lines into Runway or Hailuo prompts.
- **Audio handoff**: Hailuo and Runway Gen-4.5 do not generate native dialogue/SFX; pair them with **`export_storyboard_format` (`target: "srt"`)** or external TTS/SFX.

### Step 4: Generate Clips (When Requested)
- **Runway Gen-4.5 (Closed-Loop Multi-MCP):** If **Runway Creative MCP** (`https://mcp.runwayml.com/mcp`) is connected alongside `frameiea`, call `runway_generateImage` (optional keyframe) and `runway_generateVideo` using each cut's positive-only `promptPasteReady`, `snappedDurationSec` (`5`/`10`), and `engineAspectRatio`. Poll `runway_getTask` until finished — Runway output URLs expire in 24 hours, so immediately ingest them in Step 5 via `mediaUrl`.
- **Google Veo 3.1:** Use the `gemini-api` CLI / `@google/genai` or `google-genai` SDK if available in the user's environment, feeding each cut's `promptPasteReady`, `snappedDurationSec` (`4`/`6`/`8`), and `engineAspectRatio` (`16:9`/`9:16`).
- **Kling 3.0 / Seedance 2.5 / Hailuo / OpenAI Sora:** Feed `promptPasteReady` (or `multiShotPasses[].prompt` for multi-shot engines) into the user's configured provider MCP/CLI/API or web studio. Save outputs with cut-identifying filenames (e.g. `veo3_cut01.mp4`, `kling_cut02.mp4`) or pass the remote download URL directly in Step 5.

### Step 5: Attach Rendered Video Takes Back Into Frameiea (Local File or Remote URL)
For each generated video clip (`.mp4`, `.webm`, `.mov`) or keyframe image (`.png`, `.jpg`, `.webp`), call **`attach_cut_media`** with either `mediaPath` (local disk file) **or** `mediaUrl` (remote HTTP/HTTPS URL such as Runway Creative MCP's 24h expiring output link):
```json
{
  "filePath": "./storyboard",
  "cutNumber": 1,
  "mediaUrl": "https://dnznrvs05pmza.cloudfront.net/.../cut01.mp4?...",
  "engine": "runway_video",
  "promptUsed": "<exact promptPasteReady used>"
}
```
This downloads (for `mediaUrl`) or reads (for `mediaPath`) the clip, hashes it via SHA-256, writes `<workspaceDir>/assets/<sha256>.<ext>` permanently (stripping expiring query tokens), registers `doc.assets` + C2PA AI provenance, and attaches the take (`kind: "video"`) onto the cut in `board.auf.json`. Generating a second take on the same cut (e.g., Runway Gen-4.5 + Veo 3.1) preserves both takes so the director can compare them side-by-side in **Focus Stage → A/B Compare** or toggle live inside **Animatic Player**.

### Step 6: Export Editorial Timeline (Optional)
Once takes are approved, call **`export_storyboard_format`** with `target: "otio"` (DaVinci Resolve / Premiere Pro), `target: "capcut"`, or `target: "srt"` (subtitles). If timing changes in the NLE, call **`conform_storyboard_otio`** to sync cut durations back into `board.auf.json` non-destructively.
