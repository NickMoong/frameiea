# Frameiea MCP Server (Zero-Dependency · AUF v3)

Connect **Claude Desktop, Claude Code, Cursor, Windsurf, or Antigravity** directly to **Frameiea** (`board.auf.json` + `assets/`) so your agent can plan storyboards, let you verify pacing with a `$0` TTS/BGM animatic, compile 6-engine AI video manifests, **permanently capture expiring cloud video URLs (like Runway Creative MCP's 24h links) into local `assets/`**, and export OpenTimelineIO (`.otio`) timelines — with **zero backend and zero login**.

---

## Quick Setup (Node.js >= 18, Zero External Dependencies)

### Option A: Claude Code / Antigravity Plugin (Recommended)

```bash
# Claude Code (installs Frameiea MCP + Storyboard & 6-Engine AI Video skills)
/plugin install frameiea --marketplace NickMoong/frameiea

# Google Antigravity
agy plugin install https://github.com/NickMoong/frameiea
```

### Option B: Direct Stdio Config (Claude Desktop / Cursor / Windsurf)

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

Or via `npx` once published:

```json
{
  "mcpServers": {
    "frameiea": {
      "command": "npx",
      "args": ["-y", "-p", "frameiea", "frameiea-mcp"]
    }
  }
}
```

---

## Closed-Loop Recipe: Frameiea MCP + Runway Creative MCP in Claude

Runway Creative MCP (`https://mcp.runwayml.com/mcp`) renders clips on demand, while **Frameiea MCP** acts as your local-first **Director's Desk & Asset Hub**:

1. **Connect both MCPs in Claude:**
   - **Claude Code:**
     ```bash
     /plugin install frameiea --marketplace NickMoong/frameiea
     claude mcp add --transport http runway https://mcp.runwayml.com/mcp
     ```
   - **Claude Desktop:** Add `frameiea` in `claude_desktop_config.json` (above) and add **Runway** under *Settings → Connectors → Add Custom Connector* (`https://mcp.runwayml.com/mcp`).
2. **Block & Pre-Viz at `$0` (before burning Runway credits):**
   > *"Plan a 30s 9:16 cyberpunk courier Short into `./neon-short` using Frameiea (`write_storyboard_file` with `folderMode: true`), lock a consistent Style Bible & Character Anchors, and give me the preview link."*
   - Open `./neon-short` in [frameiea.com](https://frameiea.com/) (**Local Folder**), play the **TTS + BGM Animatic**, and tune your 3-second hook and cut durations for free.
3. **Compile & Render via Runway MCP:**
   > *"Compile a `runway_video` manifest for `./neon-short` (`compile_ai_video_manifest`), then generate Cut 1–3 with Runway MCP (`runway_generateVideo`)."*
4. **Capture Expiring 24h Runway URLs Permanently into Local `assets/`:**
   > *"Attach each finished Runway clip URL back onto its cut in `./neon-short` via Frameiea `attach_cut_media` (`mediaUrl`, `engine: "runway_video"`, `promptUsed`)."*
   - Works even in **Claude Desktop (no shell required)** — Frameiea downloads the signed URL, strips secret query parameters, deduplicates by SHA-256 into `./neon-short/assets/<hash>.mp4`, and records C2PA provenance.
5. **Compare A/B Video Takes & Ship to NLE:**
   - Generate an alternate take (e.g. Runway Gen-4.5 vs Google Veo 3.1 or Kling 3.0) on the same cut, open **Focus Stage → A/B Compare** (synchronized dual video playback) or swap takes live inside **Animatic Player**, then call `export_storyboard_format` (`target: "otio"` or `"srt"`) for DaVinci Resolve / Premiere Pro.

---

## Exposed Tools (10)

| Tool | What It Does | Output |
| :--- | :--- | :--- |
| `write_storyboard_file` | Creates/updates a validated AUF v3 storyboard on disk (`.auf.json` or unpacked `<dir>/board.auf.json` folder) | Saved path + Format Audit + `#share=v1` URL |
| `read_storyboard_file` | Reads a local `.auf.json` or folder workspace without bloating context with binary blobs | Structured cut list, Style Bible, attached media status |
| `patch_storyboard_cut` | Non-destructively updates, appends, inserts, or deletes cuts (or updates Style Bible/anchors) | Patched board + updated audit & share link |
| `compile_ai_video_manifest` | Compiles an `auf-ai-video-pack/1.0` execution manifest with duration snaps, ratio adaptation, multi-shot passes & warnings | JSON manifest for **Veo 3.1, Kling 3.0, Seedance 2.5, Hailuo, Runway Gen-4.5, Sora** |
| `compile_ai_prompts` | Compiles shot-by-shot or multi-shot prompts (`paste_ready`, `multishot`, `structured`) | Clean prompts for all 6 video engines + Midjourney + ComfyUI |
| `attach_cut_media` | Attaches a local file (`mediaPath`) **or downloads a remote HTTP/HTTPS URL (`mediaUrl`)** into `assets/<sha256>.<ext>` with C2PA provenance | Content-addressed `auf-asset://` candidate bound to cut |
| `export_storyboard_format` | Converts a storyboard to middleware formats | `.otio`, `.srt`, `.fountain`, `.fdx`, Obsidian `.canvas`, CapCut, Storyboarder, DiViNa |
| `conform_storyboard_otio` | Re-imports timing & cut order edits from DaVinci/Premiere `.otio` non-destructively | Conformed AUF v3 board preserving sketches, bubbles & video takes |
| `create_storyboard_link` | Builds an AUF v3 storyboard directly in memory and mints a share link | Clickable `https://frameiea.com/#share=v1...` Read-Only Animatic & Remix URL |
| `script_to_storyboard_link` | Auto-splits raw scripts and stories into cuts and scenes by the same rules as the app (prose, `S#1.` / `INT.` headings, `Name: line`, `Narration:`, `SFX:`, `[CU]`, `[2.5s]`, numbered cuts). `subdivide: false` keeps one cut per block | Clickable Frameiea preview/remix URL + AUF v3 JSON |

## Exposed Workflow Prompts (3)

| Prompt | Purpose |
| :--- | :--- |
| `plan_ai_video_storyboard` | End-to-end storyboard planning, Style Bible lock, local folder save & engine manifest compilation |
| `batch_render_ai_video` | Closed-loop manifest compilation, rendering (Runway MCP / CLI), and `attach_cut_media` (`mediaPath` or `mediaUrl`) ingestion |
| `script_to_webtoon_or_shorts` | Raw script → structured Webtoon or Shorts board with format diagnostics and clickable share link |
