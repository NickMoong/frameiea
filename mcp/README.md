# Frameiea MCP Server & Official Agent Plugin (Zero-Dependency)

Connect **Claude Code**, **Google Antigravity**, **Cursor**, **Windsurf**, or **Claude Desktop** directly to **Frameiea** so your coding/creative agent can run the full storyboard and AI video loop locally — **zero backend, zero login, zero `npm install`**.

- **Read / Write / Patch Local Boards**: Directly creates and edits `board.auf.json` + `assets/<sha256>.<ext>` folders 100% compatible with Frameiea's browser **Local Folder Sync**.
- **Universal 6-Engine AI Video Compiler**: Compiles native prompts, multi-shot sequences, and `auf-ai-video-pack/1.0` execution manifests for **Google Veo 3.1**, **Kling 3.0**, **Seedance 2.5**, **Hailuo (MiniMax)**, **Runway Gen-4.5**, and **OpenAI Sora** (plus Midjourney & ComfyUI).
- **Closed-Loop Video Take Ingestion**: Attaches rendered `.mp4`/`.webm`/`.mov` video clips and keyframe images back onto cuts with SHA-256 deduplication and C2PA provenance so Frameiea plays them live.
- **Zero-Backend Preview & NLE Round-Trip**: Mints clickable `https://frameiea.com/#share=v1...` live preview links and exports/conforms OpenTimelineIO (`.otio`), `.srt`, Fountain, Final Draft (`.fdx`), Obsidian Canvas, and CapCut.

---

## 1. Install in Claude Code

### Option A: Official Plugin (Recommended — installs MCP Server + Skills together)
```text
/plugin install frameiea --marketplace NickMoong/frameiea
```
*(Or in two steps on older versions: `/plugin marketplace add NickMoong/frameiea` then `/plugin install frameiea@frameiea`.)*

### Option B: Standalone MCP Server via CLI
```bash
# Via npx (once published to npm)
claude mcp add frameiea -- npx -y -p frameiea frameiea-mcp

# Or directly from a local clone (Node.js >= 18, zero npm install required)
claude mcp add frameiea -- node /absolute/path/to/frameiea/mcp/server.mjs
```

---

## 2. Install in Google Antigravity

### Option A: Official Antigravity Plugin (Recommended — installs MCP Server + Skills together)
```bash
agy plugin install https://github.com/NickMoong/frameiea
```
*(Or from a local clone: `agy plugin install ./path/to/frameiea`.)*

### Option B: Manual Global MCP Config (`~/.gemini/config/mcp_config.json`)
```json
{
  "mcpServers": {
    "frameiea": {
      "command": "node",
      "args": ["/absolute/path/to/frameiea/mcp/server.mjs"]
    }
  }
}
```

---

## 3. Install in Cursor, Windsurf, or Claude Desktop

Add to your MCP configuration (`mcp.json` / `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "frameiea": {
      "command": "node",
      "args": ["/absolute/path/to/frameiea/mcp/server.mjs"]
    }
  }
}
```

---

## Exposed MCP Tools (10)

| Tool | Purpose | Key Inputs / Output |
| :--- | :--- | :--- |
| `create_storyboard_link` | Build an AUF v3 storyboard from structured cuts + Style Bible | Clickable `https://frameiea.com/#share=v1...` URL + `aufDocument` + `audit` |
| `script_to_storyboard_link` | Auto-split a raw text script (`"dialogue"`, `Narration:`, `SFX:`, `[CU]`, `[2.5s]`) | Clickable live preview/remix URL + structured cuts |
| `read_storyboard_file` | Read & audit local `.auf.json` or unpacked folder (`<dir>/board.auf.json`) | Token-safe summary (strips base64 blobs), disk asset status, Shorts/format audit |
| `write_storyboard_file` | Save AUF v3 board to disk (`.auf.json` or `<dir>/board.auf.json`) | Accepts `aufDocument`, `cuts`, or raw `script`; returns saved path + `#share=` URL |
| `patch_storyboard_cut` | Non-destructively `update`, `append`, `insert`, or `delete` a cut or Style Bible | Preserves sketches, overlays, unrelated cuts, and attached video/image takes |
| `compile_ai_prompts` | Compile shot-by-shot or multi-shot prompts (`paste_ready`, `multishot`, `structured`) | Supports Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, Sora, Midjourney, ComfyUI |
| `compile_ai_video_manifest` | Compile machine-readable `auf-ai-video-pack/1.0` execution manifest | Duration snapping, ratio adaptation, compatibility warnings, FLF2V paths, multi-shot passes |
| `attach_cut_media` | Attach generated `.mp4`/`.webm`/`.mov` or `.png`/`.jpg`/`.webp` take onto a cut | SHA-256 `assets/<hash>.<ext>` (`auf-asset://`), auto-matches cut & engine from filename |
| `export_storyboard_format` | Export middleware formats (`otio`, `srt`, `fountain`, `fdx`, `canvas`, `capcut`, `storyboarder`, `divina`, `auf`) | Returns text or writes directly to `outputPath` |
| `conform_storyboard_otio` | Pull edited OpenTimelineIO (`.otio`) timing & cut order back into AUF v3 | Losslessly updates `board.auf.json` in place without losing visuals or Style Bible |

## Exposed MCP Prompts (3)

| Prompt | Description |
| :--- | :--- |
| `plan_ai_video_storyboard` | Plan a storyboard with locked Style Bible, save `board.auf.json`, mint preview link, and compile a 6-engine manifest |
| `batch_render_ai_video` | Inspect local board, compile `auf-ai-video-pack/1.0`, generate clips, and attach `.mp4` takes back with `attach_cut_media` |
| `script_to_webtoon_or_shorts` | Convert raw text script into a Webtoon or Shorts storyboard with format audit & live preview URL |

## Bundled Agent Skills (2)

- [`skills/frameiea-storyboard/SKILL.md`](../skills/frameiea-storyboard/SKILL.md) — Storyboard, Webtoon, Shorts, Local Folder Sync, and NLE export/conform workflow.
- [`skills/frameiea-ai-video/SKILL.md`](../skills/frameiea-ai-video/SKILL.md) — 6-Engine AI Video Production workflow + [`references/ai-video-engines.md`](../skills/frameiea-ai-video/references/ai-video-engines.md).

---

## Example Prompts for Claude Code & Antigravity

- *"Plan a 30-second cyberpunk courier YouTube Short with a <= 2.5s hook, lock a neon-rain Style Bible, save `./storyboard/board.auf.json`, and compile a Google Veo 3.1 execution manifest."*
- *"Read `./storyboard`, compile Kling 3.0 multi-shot passes, and show any duration or aspect-ratio warnings."*
- *"Attach all rendered clips in `./renders/*.mp4` to their matching cuts in `./storyboard/board.auf.json` and export `timeline.otio` + `captions.srt`."*
