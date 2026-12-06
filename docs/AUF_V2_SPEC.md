# AUF Storyboard v2 Specification (`.auf.json`)

**AUF (Animation & Storyboard Unified Format) v2** is Frameiea's open, portable, vendor-neutral JSON file format to persist and exchange tool-agnostic storyboards.

- **Canonical Source of Truth:** [`src/types/storyboard.ts`](../src/types/storyboard.ts) and [`src/core/schema.ts`](../src/core/schema.ts)
- **File Extension:** `.auf.json`
- **Encoding:** UTF-8 JSON

---

## Design Guarantees

1. **Strict Validation (`SB-INV-1`):** `parseStoryboardDocument(raw)` validates JSON syntax and schema constraints with `StoryboardDocumentSchema.safeParse(...)`. Invalid files return `{ ok: false, reason }` instead of silently discarding or overwriting data.
2. **Lossless Passthrough Preservation:** Every Zod object schema in `src/core/schema.ts` calls `.passthrough()`. Unknown fields placed on the document, style bible, cuts, narrative, direction, visuals, candidates, sketches, strokes, overlays, or refs (for example by custom scripts, AI agents, or external pipelines) are preserved across parse and export cycles.
3. **Deterministic Cut Reindexing:** On parse, `reindexCuts(cuts)` normalizes `cut.order` sequentially from `0` to `cuts.length - 1` and repairs dangling `visuals.activeCandidateId` references (falling back to `candidates[0]?.id`, or removing `activeCandidateId` if `candidates` is empty).

---

## Top-Level Types & Enums

| Type | Allowed Values |
| :--- | :--- |
| `StoryboardPreset` | `'standard' \| 'webtoon' \| 'animation' \| 'shorts'` |
| `FrameieaFormatId` | `'webtoon' \| 'film' \| 'shorts' \| 'sns' \| 'animation'` |
| `StoryboardAspectRatio` | `'16:9' \| '9:16' \| '4:3' \| '1:1' \| 'webtoon'` |
| `StoryboardAct` | `'intro' \| 'event' \| 'tension' \| 'climax'` |
| `CutVisualSource` | `'upload' \| 'external' \| 'local_ai' \| 'cloud_ai' \| 'library'` |
| `CutOverlayType` | `'speech_bubble' \| 'narration_box' \| 'subtitle' \| 'arrow' \| 'note'` |
| `CutOverlayVariant` | `'normal' \| 'shout' \| 'thought' \| 'narration' \| 'sfx'` |
| `WebtoonPanelLayout` | `'full' \| 'center' \| 'left' \| 'right'` |
| `WebtoonBackground` | `'white' \| 'dark'` |

Preset defaults used by `createEmptyStoryboard`:

| Preset | `defaultAspectRatio` | `fps` |
| :--- | :---: | :---: |
| `'standard'` | `'4:3'` | `24` |
| `'webtoon'` | `'webtoon'` | `24` |
| `'animation'` | `'16:9'` | `24` |
| `'shorts'` | `'9:16'` | `30` |

---

## Schema Reference

### `StoryboardDocument`

Root object of an `.auf.json` file.

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `formatVersion` | `2` | Yes | Literal `2` |
| `id` | `string` | Yes | Non-empty (`min(1)`) |
| `projectId` | `string` | Yes | Non-empty (`min(1)`) |
| `episodeId` | `string` | No | Optional episode identifier |
| `title` | `string` | Yes | Board title |
| `preset` | `StoryboardPreset` | Yes | `'standard' \| 'webtoon' \| 'animation' \| 'shorts'` |
| `fps` | `number` | Yes | Positive (`> 0`) |
| `defaultAspectRatio` | `StoryboardAspectRatio` | Yes | `'16:9' \| '9:16' \| '4:3' \| '1:1' \| 'webtoon'` |
| `defaultGutterPx` | `number` | No | `0` to `200` |
| `webtoonBackground` | `WebtoonBackground` | No | `'white' \| 'dark'` |
| `activeFormat` | `FrameieaFormatId` | No | `'webtoon' \| 'film' \| 'shorts' \| 'sns' \| 'animation'` |
| `styleBible` | `StoryStyleBible` | No | Project-wide visual/continuity guidance |
| `characterAnchors` | `CellRef[]` | No | Project-wide character reference anchors |
| `cuts` | `StoryboardCut[]` | Yes | Ordered array of cuts |
| `importedFromCanvasAt` | `number` | No | Unix epoch milliseconds when imported from v1 canvas |
| `updatedAt` | `number` | Yes | Unix epoch milliseconds |

#### `StoryStyleBible`

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `visualStyle` | `string` | No | Art direction / rendering style description |
| `negativePrompt` | `string` | No | Elements to avoid in AI generation |
| `genre` | `string` | No | Genre / tone tag |
| `continuityNotes` | `string` | No | World/lighting/costume continuity notes |

---

### `StoryboardCut`

Represents a single panel, shot, or story beat.

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Non-empty (`min(1)`) |
| `order` | `number` | Yes | Non-negative integer (`int >= 0`), reindexed from `0` |
| `sourceNodeId` | `string` | No | Tracks original node ID for non-destructive v1 canvas migration |
| `sourceCellId` | `string` | No | Tracks original cell ID |
| `narrative` | `StoryboardCutNarrative` | Yes | Story beat, dialogue, narration, SFX, and notes |
| `direction` | `StoryboardCutDirection` | Yes | Camera, timing, aspect ratio, and webtoon gutter controls |
| `refs` | `CellRef[]` | Yes | Linked character/location/story references (`StoryboardRef`) |
| `visuals` | `StoryboardCutVisuals` | Yes | Image/video takes, vector sketch, and overlays |
| `externalBrief` | `string` | No | Optional external tool/AI handoff brief |

#### `StoryboardCutNarrative`

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `episodeId` | `string` | No | Optional episode identifier |
| `sceneOffset` | `number` | No | Optional scene offset |
| `act` | `StoryboardAct` | No | `'intro' \| 'event' \| 'tension' \| 'climax'` |
| `action` | `string` | Yes | Beat / visual action description (may be `""`) |
| `dialogue` | `string` | Yes | Spoken dialogue (may be `""`) |
| `narration` | `string` | Yes | Voiceover or narration text (may be `""`) |
| `sfx` | `string` | Yes | Sound effects (may be `""`) |
| `caption` | `string` | Yes | Subtitle / SNS slide caption (may be `""`) |
| `speaker` | `string` | No | Speaker name |
| `notes` | `string` | No | Production or director notes |

#### `StoryboardCutDirection`

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `shotSize` | `string` | No | e.g. `'WS'`, `'MS'`, `'CU'`, `'ECU'` |
| `cameraAngle` | `string` | No | e.g. `'Eye Level'`, `'Low Angle'`, `'High Angle'` |
| `cameraMove` | `string` | No | e.g. `'Static'`, `'Pan'`, `'Dolly In'` |
| `transition` | `string` | No | e.g. `'Cut'`, `'Fade'`, `'Dissolve'` |
| `durationMs` | `number` | No | Non-negative (`>= 0`) cut duration in milliseconds |
| `aspectRatio` | `StoryboardAspectRatio` | No | Per-cut aspect ratio override |
| `gutterAfterPx` | `number` | No | `0` to `320` vertical spacing after cut in webtoon mode |
| `panelLayout` | `WebtoonPanelLayout` | No | `'full' \| 'center' \| 'left' \| 'right'` |

---

### `StoryboardCutVisuals` & `CutVisualCandidate`

#### `StoryboardCutVisuals`

| Field | Type | Required | Notes |
| :--- | :--- | :---: | :--- |
| `candidates` | `CutVisualCandidate[]` | Yes | Visual takes (`T1`, `T2`, ...) attached to the cut |
| `activeCandidateId` | `string` | No | ID of the active candidate in `candidates` |
| `sketch` | `CutSketch` | No | Freehand / stamp vector sketch |
| `overlays` | `CutOverlay[]` | Yes | Speech bubbles, narration boxes, subtitles, arrows, notes |

#### `CutVisualCandidate`

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Non-empty (`min(1)`) |
| `kind` | `'image' \| 'video'` | Yes | Media type |
| `url` | `string` | Yes | Non-empty (`min(1)`): data URI, relative path, or URL |
| `source` | `CutVisualSource` | Yes | `'upload' \| 'external' \| 'local_ai' \| 'cloud_ai' \| 'library'` |
| `createdAt` | `number` | Yes | Unix epoch milliseconds |
| `promptUsed` | `string` | No | Positive prompt recorded for this take |
| `negativeUsed` | `string` | No | Negative prompt recorded for this take |
| `seed` | `number` | No | Generation seed |
| `adapterId` | `string` | No | Generator/adapter identifier |
| `label` | `string` | No | Display label (e.g. `"Take 1"`) |

---

### `CutSketch` & `SketchStroke`

#### `CutSketch`

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `strokes` | `SketchStroke[]` | Yes | Ordered list of vector strokes |
| `viewBox` | `string` | Yes | Non-empty (`min(1)`), e.g. `"0 0 800 600"` |

#### `SketchStroke`

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Non-empty (`min(1)`) |
| `points` | `SketchPoint[]` | Yes | Array of `[x, y]` or `[x, y, pressure]` tuples |
| `path` | `string` | No | Legacy SVG `d` path string compatibility |
| `color` | `string` | Yes | Non-empty (`min(1)`) CSS color |
| `width` | `number` | Yes | Positive (`> 0`) stroke width |

---

### `CutOverlay`

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Non-empty (`min(1)`) |
| `type` | `CutOverlayType` | Yes | `'speech_bubble' \| 'narration_box' \| 'subtitle' \| 'arrow' \| 'note'` |
| `x` | `number` | Yes | Normalized or stage X coordinate |
| `y` | `number` | Yes | Normalized or stage Y coordinate |
| `width` | `number` | No | Overlay width |
| `height` | `number` | No | Overlay height |
| `text` | `string` | No | Overlay text content |
| `style` | `Record<string, string \| number>` | No | Style overrides (e.g. `variant` matching `CutOverlayVariant`) |

---

### `StoryboardRef` (`CellRef`)

Used in `StoryboardDocument.characterAnchors` and `StoryboardCut.refs` to attach character, location, or lore references without coupling to an external database.

| Field | Type | Required | Constraints / Notes |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Non-empty (`min(1)`) |
| `title` | `string` | Yes | Reference name (e.g. `"Sora"`) |
| `type` | `string` | No | Optional category (`'Character'`, `'Location'`, etc.) |
| `summary` | `string` | No | Visual traits or continuity summary |

---

## Minimal Valid `.auf.json` Example

The example below validates cleanly against `StoryboardDocumentSchema` in `src/core/schema.ts`:

```json
{
  "formatVersion": 2,
  "id": "sb_example_001",
  "projectId": "proj_example_001",
  "title": "Rainy Rooftop",
  "preset": "standard",
  "fps": 24,
  "defaultAspectRatio": "16:9",
  "activeFormat": "film",
  "styleBible": {
    "visualStyle": "Moody neo-noir lighting, rain reflections",
    "genre": "Thriller"
  },
  "characterAnchors": [
    {
      "id": "ref_char_1",
      "title": "Minjun",
      "type": "Character",
      "summary": "Dark trench coat, silver watch"
    }
  ],
  "cuts": [
    {
      "id": "cut_001",
      "order": 0,
      "narrative": {
        "act": "intro",
        "action": "Rain drums on the rooftop skylight as Minjun checks his watch.",
        "dialogue": "You're three minutes late.",
        "narration": "",
        "sfx": "Rain patter",
        "caption": "",
        "speaker": "Minjun"
      },
      "direction": {
        "shotSize": "MS",
        "cameraAngle": "Eye Level",
        "durationMs": 2500,
        "aspectRatio": "16:9"
      },
      "refs": [
        {
          "id": "ref_char_1",
          "title": "Minjun",
          "type": "Character"
        }
      ],
      "visuals": {
        "candidates": [],
        "overlays": []
      }
    }
  ],
  "updatedAt": 1765000000000
}
```
