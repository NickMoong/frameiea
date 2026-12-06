# AUF Storyboard v3 Specification (`.auf.json` & `.aufz`)

**AUF (Animation & Storyboard Unified Format) v3 (`auf/3.0`)** is Frameiea's open, vendor-neutral, story-first middleware interchange format for visual narratives — bridging scripts, storyboards, webtoons, video NLEs, drawing apps, and AI pipelines without lock-in.

- **Canonical Source of Truth:** [`src/types/storyboard.ts`](../src/types/storyboard.ts) & [`src/core/schema.ts`](../src/core/schema.ts)
- **Official Draft 2020-12 JSON Schema:** [`docs/schemas/auf-v3.schema.json`](schemas/auf-v3.schema.json) (live URI: `https://frameiea.com/schemas/auf-v3.schema.json`)
- **Dual Packaging:**
  - **`.auf.json`** — Plain UTF-8 JSON (Git-friendly, LLM/MCP-friendly, external/URI asset references)
  - **`.aufz`** — Portable ZIP archive (`application/vnd.frameiea.auf+zip`) bundling `manifest.json`, lightweight `board.auf.json`, and deduplicated binary media under `assets/`
- **Backward Compatibility:** Every AUF v2 file (`formatVersion: 2`, [AUF_V2_SPEC.md](AUF_V2_SPEC.md)) is losslessly migrated on parse to AUF v3 with 100% passthrough preservation, and `serializeStoryboardDocument(doc, { targetVersion: 2 })` supports legacy v2 downgrade.

---

## Architectural Foundations (Inspired by Global Standards)

1. **Lean Story Core + Modular Extensions (glTF 2.0 pattern):**
   - Root declares `$schema`, `spec: "auf/3.0"`, `extensionsUsed`, and `extensionsRequired`.
   - Typed/namespaced tool extensions live in `extensions` (`auf_webtoon`, `auf_ai_production`, `auf_nle_conform`, `auf_canvas_view`, `ext_otio`, etc.), cleanly separated from unstructured application data in `extras` (and legacy `.passthrough()` keys).
   - If a loader encounters an unsupported entry in `extensionsRequired`, it fails strictly and explicitly (`SB-INV-1`).
2. **Non-Destructive Layer Cascade (OpenUSD LIVRPS pattern):**
   - `StoryboardCut.formatOverrides[formatId]` lets a single story store independent per-format timing, aspect ratio, webtoon gutter, focal point (`0..1`), crop zoom, and hidden overlays without mutating base story data.
   - Projection resolves strictly in cascade order: `formatOverrides[formatId] > cut.direction explicit override > format preset default`.
3. **Zero-Drift Rational Timing (OpenTimelineIO `opentime` pattern):**
   - Root `timing.fps` stores an exact rational fraction `{ num, den }` (e.g. `24000/1001` for `23.976fps`, `24/1`, `30/1`), alongside `direction.durationFrames` for frame-accurate NLE round-tripping.
4. **Asset Pool, Dual Packaging & C2PA Provenance (dotLottie / Penpot / OTIOZ / C2PA pattern):**
   - Root `assets` maps stable `assetId` keys to `AufAsset` records (`uri`, `mime`, `sha256`, `bytes`, and C2PA-aligned `provenance`: `origin`, `generator`, `c2paDigitalSourceType`, `promptUsed`, `seed`).
   - `.aufz` archives extract & deduplicate inline `data:` images into `assets/`, keeping `board.auf.json` compact and diffable.
5. **$N + M$ Middleware Adapter Engine & Round-Trip Conformation (OTIO / Pandoc / Toon Boom / MovieLabs OMC pattern):**
   - Stable cut UIDs (`cut.id`) and `externalIds` allow external tools (starting with **OpenTimelineIO `.otio` / `.otioz`** for DaVinci Resolve & Adobe Premiere Pro) to edit timing and cut order and **conform back** into Frameiea without losing sketches, speech bubbles, visual takes, or Style Bible settings.
   - Every adapter returns an explicit `AdapterLossReport` (`losslessFields`, `approximatedFields`, `droppedFields`, `diagnostics`).

---

## `.aufz` Archive Layout

```text
my-storyboard.aufz (ZIP Archive, MIME: application/vnd.frameiea.auf+zip)
├── manifest.json          # manifestVersion ("1.0"), spec, featureFlags, extensionsUsed/Required, counts
├── board.auf.json         # Lightweight AUF v3 JSON referencing `auf-asset://assets/...`
├── assets/                # SHA-256 deduplicated media binaries (STORE for compressed media)
│   └── ast_001_e3b0c442.png
└── preview/
    └── cover.png          # Optional cover thumbnail
```

---

## OpenTimelineIO (`.otio` / `.otioz`) Interchange Mapping

| AUF v3 Concept | ASWF OpenTimelineIO Schema | Round-Trip Conform |
| :--- | :--- | :---: |
| `StoryboardDocument` | `Timeline.1` (`global_start_time`, `metadata.frameiea`) | Preserved |
| `timing.fps` | `RationalTime.1` (`rate`) | Synced |
| `cuts[]` | `Track.1 (Video)` $\rightarrow$ `Clip.2[]` | **Order Conformed** |
| `direction.durationMs / durationFrames` | `Clip.2.source_range` (`TimeRange.1`) | **Duration Conformed** |
| `visuals.candidates[]` | `Clip.2.media_references` (`DEFAULT_MEDIA`, `TAKE_1`, ...) | Untouched on conform |
| `narrative.act` + dialogue/action | `Marker.2` (Act-colored: `GREEN`/`BLUE`/`ORANGE`/`RED`) + `Clip.2.metadata.frameiea` | Untouched on conform |
| `audioTracks[]` | `Track.1 (Audio)` $\rightarrow$ `Clip.2[]` | Preserved |
| Rendered Panels (`.otioz`) | `version.txt` (`1.0.0`) + `content.otio` + `media/CUT_001.png` (`STORE`) | NLE-ready |

---

## Built-In $N + M$ Adapter Ecosystem (`src/core/adapters/`, 11 Official Adapters)

| Adapter | Formats | Direction | Target Programs |
| :--- | :--- | :---: | :--- |
| **OpenTimelineIO** (`otio.ts`) | `.otio`, `.otioz` | Export · Import · **Conform** | DaVinci Resolve, Adobe Premiere Pro, Blender VSE/StoryLiner, Nuke Studio, OpenRV |
| **Layered PSD / PSB** (`psd.ts`) | `.psd`, `.psb` | Export | Clip Studio Paint, Adobe Photoshop, Procreate, Affinity Photo *(auto-PSB > 30,000px, separate Cut folders + Draft Sketch + Editable Text layers)* |
| **OpenRaster** (`openRaster.ts`) | `.ora` | Export | Krita, GIMP, MyPaint, Scribus |
| **Fountain** (`fountain.ts`) | `.fountain` | Export · Import · **Conform** | Highland 2, Beat, Fade In, Obsidian, VS Code |
| **Final Draft XML** (`fdx.ts`) | `.fdx` | Export · Import | Final Draft, Fade In, WriterDuet, Highland 2 |
| **JSON Canvas 1.0** (`jsonCanvas.ts`) | `.canvas` | Export · Import | Obsidian, Kinopio, Heptabase *(preserves spatial `views.canvas` & graph reading order)* |
| **ComfyUI Production** (`comfyui.ts`) | `.json`, PNG `prompt`/`workflow` | Export (FLF2V + Templates) · **PNG Metadata Extract** | ComfyUI, Wan 2.1/2.2, LTX-Video, Flux/SDXL *(auto-populates prompt/seed/C2PA provenance on PNG drop)* |
| **CapCut Local Draft** (`capcut.ts`) | `draft_content.json`, `.zip` | Export *(Beta)* | CapCut Desktop, JianYing *(microsecond timeline + video/text subtitle tracks)* |
| **Wonder Unit Storyboarder** (`storyboarder.ts`) | `.storyboarder` | Export · Import | Wonder Unit Storyboarder *(preserves `uid`, duration, dialogue, action, notes & aspect ratio)* |
| **Readium DiViNa** (`divina.ts`) | `.divina`, `.cbz` | Export | Readium Readers, Thorium, Komga, Kavita, Mihon *(W3C/EDRLab DiViNa manifest + `ComicInfo.xml`, `ttb`/`scrolled` for webtoons)* |
| **Object-ID CSV Conform** (`csvConform.ts`) | `.csv` | Export · **Conform** | Excel, Google Sheets, Notion, ShotGrid, Toon Boom Storyboard Pro *(immutable `CutID` key for non-destructive translation/text/duration conform)* |

---

## Standalone SDK, `auf` CLI & Zero-Dependency MCP Server

Build the standalone zero-DOM ESM SDK and Node CLI:

```bash
npm run build:sdk
```

Outputs `dist-sdk/auf-core.mjs` (`package.json` `exports["."]`) and `dist-sdk/auf-cli.mjs` (`bin.auf`).

```bash
# Validate any .auf.json (v2 or v3) or .aufz archive
node dist-sdk/auf-cli.mjs validate my-board.auf.json

# List all 11 registered adapters
node dist-sdk/auf-cli.mjs adapters

# Convert between any supported formats (Pandoc for Storyboards)
node dist-sdk/auf-cli.mjs convert my-board.auf.json --to otioz -o timeline.otioz --format film
node dist-sdk/auf-cli.mjs convert my-board.auf.json --to psd -o episode.psd --format webtoon
node dist-sdk/auf-cli.mjs convert my-board.auf.json --to divina -o episode.divina --format webtoon
node dist-sdk/auf-cli.mjs convert my-board.auf.json --to capcutzip -o capcut-draft.zip --format shorts
node dist-sdk/auf-cli.mjs convert script.fountain --to canvas -o beats.canvas

# Non-destructive round-trip conform from Resolve/Premiere (.otio), Fountain (.fountain), or Excel/Sheets (.csv)
node dist-sdk/auf-cli.mjs conform my-board.auf.json edited-in-resolve.otio -o updated.auf.json
node dist-sdk/auf-cli.mjs conform my-board.auf.json localized-shotlist.csv -o updated.auf.json
```

### AI Agent MCP Server (`mcp/lib.mjs`, v0.3.0)

Zero external npm dependencies (`node:zlib` only), emitting canonical AUF v3 (`formatVersion: 3`, `spec: "auf/3.0"`) documents with 5 JSON-RPC 2.0 tools:
- `create_storyboard_link` — Mint an AUF v3 storyboard + zero-backend `#share=v1.` live preview URL.
- `script_to_storyboard_link` — Auto-split raw script text into structured AUF v3 cuts + live share link.
- `compile_ai_prompts` — Compile consistent shot-by-shot prompts (`kling_video`, `veo_video`, `runway_video`, `midjourney`, `comfy_external`).
- `export_storyboard_format` — Convert AUF storyboards directly to `otio`, `fountain`, `fdx`, `canvas`, `capcut`, `storyboarder`, `divina`, or `auf`.
- `conform_storyboard_otio` — Non-destructively conform edited OpenTimelineIO cut order & durations back onto an AUF document and return a refreshed `#share=v1.` link.

---

## Regenerating the Official JSON Schema

Whenever `src/core/schema.ts` changes, regenerate the Draft 2020-12 JSON Schema artifacts:

```bash
npm run schema:generate
```

This updates both [`docs/schemas/auf-v3.schema.json`](schemas/auf-v3.schema.json) and `public/schemas/auf-v3.schema.json` and is verified by `tests/unit/schema.test.ts`.
