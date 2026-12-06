# Universal 6-Engine AI Video Quick Reference

This reference documents the exact syntax rules, constraints, and capabilities compiled by Frameiea (`src/core/handoff.ts` and `mcp/lib.mjs`).

| Engine (`engine` ID) | Duration Buckets (s) | Native Ratios | Native Audio | Multi-Shot Pass Cap | Negative Prompt | Signature Prompt Syntax |
| :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| **Google Veo 3.1** (`veo_video`) | `4, 6, 8` | `16:9`, `9:16` | Yes | Single shot (`FLF2V` chain) | Yes | 5-part cinematography + `Audio:` dialogue/VO/SFX cues |
| **Kling 3.0** (`kling_video`) | `3, 5, 8, 10, 15` | `16:9`, `9:16`, `1:1` | Yes | `<= 6 shots` / `<= 15s` | Yes | `@Element1` anchors + `Shot N [start-end]` AI Director blocks |
| **Seedance 2.5** (`seedance_video`) | `4, 5, 8, 10, 15, 30` | `16:9`, `9:16`, `1:1`, `4:3` | Yes | `<= 8 beats` / `<= 30s` | No (positive-only) | `@Image1` refs + `Beat N (start-end · @KeyframeN)` sequences |
| **Hailuo (MiniMax)** (`hailuo_video`) | `6, 10` | `16:9`, `9:16`, `1:1` | No | Single shot (`FLF2V` chain) | No (positive-only) | **Strictly leading** `[Camera]` bracket command + positive visual prose |
| **Runway Gen-4.5** (`runway_video`) | `5, 10` | `16:9`, `9:16`, `1:1`, `4:3` | No | Single shot (`FLF2V` chain) | No (positive-only) | Strictly positive DP kinetic physics & lens trajectory phrasing |
| **OpenAI Sora** (`sora_video`) | `4, 5, 8, 10, 12, 15, 20` | `16:9`, `9:16`, `1:1` | Yes | `<= 6 cards` / `<= 20s` | No (positive-only) | Continuous world-simulation prose + `[0.0s] Card N` Storyboard Cards |

## Hailuo Leading `[Camera]` Bracket Mapping

Frameiea deterministically maps `direction.cameraMove` values to MiniMax Hailuo bracket commands placed at character 0 of the prompt:

- `Static` -> `[Static shot]`
- `Push In` / `Rack Focus` -> `[Push in]`
- `Pull Out` -> `[Pull out]`
- `Pan Left` / `Pan Right` -> `[Pan left]` / `[Pan right]`
- `Tilt Up` / `Tilt Down` -> `[Tilt up]` / `[Tilt down]`
- `Truck Left` / `Truck Right` -> `[Truck left]` / `[Truck right]`
- `Pedestal Up` / `Pedestal Down` -> `[Pedestal up]` / `[Pedestal down]`
- `Orbit Left` / `Orbit Right` -> `[Orbit left]` / `[Orbit right]`
- `Zoom In` / `Zoom Out` -> `[Zoom in]` / `[Zoom out]`
- `Handheld` -> `[Shake]`
- `Tracking` -> `[Tracking shot]`

## Filename Auto-Matching (`attach_cut_media`)

When calling `attach_cut_media`, if `cutId` and `cutNumber` are omitted, Frameiea infers the target cut and generator automatically from filenames:
- Cut number patterns: `CUT_001.mp4`, `cut02.mp4`, `shot_3.webm`, `scene-04.mov`, `01_opening.mp4`
- Engine patterns: `veo3_*`, `kling_*`, `seedance_*` / `jimeng_*`, `hailuo_*` / `minimax_*`, `runway_*` / `gen45_*`, `sora_*`
