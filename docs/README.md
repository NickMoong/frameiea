# Frameiea Documentation & Project Structure

Welcome to the **Frameiea** documentation hub. This guide maps every document and folder in the repository so contributors and curious users can find anything in seconds.

---

## 📚 Documentation Map

| Document | Purpose |
| :--- | :--- |
| [README.md](../README.md) | Main project overview, 3-step guide, and live demo (English) |
| [docs/i18n/](i18n/) | Translated READMEs ([한국어](i18n/README.ko.md) · [日本語](i18n/README.ja.md) · [简体中文](i18n/README.zh-CN.md) · [Español](i18n/README.es.md)) |
| [PHILOSOPHY.md](../PHILOSOPHY.md) | Core product principles (*"Story First, Drawing Optional"*) |
| [AUF_V3_SPEC.md](AUF_V3_SPEC.md) | Open `.auf.json` / `.aufz` v3 middleware & OTIO interchange specification |
| [AUF_V2_SPEC.md](AUF_V2_SPEC.md) | Legacy AUF v2 `.auf.json` specification (auto-migrated to v3 on parse) |
| [schemas/auf-v3.schema.json](schemas/auf-v3.schema.json) | Official Draft 2020-12 JSON Schema for AUF v3 |
| [mcp/README.md](../mcp/README.md) | Zero-dependency MCP server for Claude, Cursor & AI agents |
| [skills/frameiea-storyboard/SKILL.md](../skills/frameiea-storyboard/SKILL.md) | Open Agent Skill for script-to-storyboard generation |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | How to report bugs, suggest features, or submit PRs |
| [ANALYTICS.md](ANALYTICS.md) | Privacy-first analytics & GA4 configuration |
| [CUSTOM_DOMAIN.md](CUSTOM_DOMAIN.md) | Custom domain & deployment setup |
| [LAUNCH_KIT.md](LAUNCH_KIT.md) | Launch assets & community announcement templates |
| [CHANGELOG.md](../CHANGELOG.md) | Release history |
| [SECURITY.md](../SECURITY.md) | Security policy & responsible disclosure |

---

## 🗂 Repository Folder Structure

```text
frameiea/
├── public/                 # Static assets (favicon.svg, manifest, OG assets)
├── docs/                   # All documentation & media assets
│   ├── README.md           # This index & architecture map
│   ├── i18n/               # Multilingual READMEs (ko, ja, zh-CN, es)
│   ├── screenshots/        # Demo GIF & workspace screenshots
│   ├── AUF_V2_SPEC.md      # Open storyboard JSON schema spec
│   ├── ANALYTICS.md        # Analytics guide
│   ├── CUSTOM_DOMAIN.md    # Domain & hosting guide
│   └── LAUNCH_KIT.md       # Launch & promotion kit
├── src/                    # Application source (strictly layered)
│   ├── core/               # Pure, browser-free domain logic
│   │   ├── formats.ts      # 5-format projection engine & live Format Audit
│   │   ├── handoff.ts      # AI prompt generators (Midjourney, Kling, Runway, Veo, ComfyUI)
│   │   ├── ops.ts          # Storyboard cut operations (split, merge, reorder)
│   │   ├── pngMeta.ts      # Pure PNG tEXt chunk AUF v2 embed/extract (ComfyUI-style Remix PNGs)
│   │   ├── presets.ts      # Format starter presets
│   │   ├── schema.ts       # Zod validation for AUF v2 (.auf.json)
│   │   ├── scriptImport.ts # Offline script/novel -> cuts parser
│   │   ├── shareLink.ts    # Zero-backend URL hash sharing
│   │   ├── stamps.ts       # 1-click composition stamps
│   │   ├── storyArc.ts     # Intro / Event / Tension / Climax arc stats
│   │   └── templates.ts    # 1-click starter templates
│   ├── adapters/           # Browser I/O boundaries (IndexedDB, exports, analytics)
│   ├── i18n/               # Modular 5-language i18n (en, ko, ja, zh, es)
│   │   ├── index.ts        # Language registry, storage & t() helper
│   │   ├── useT.ts         # React hook
│   │   └── locales/        # Per-language dictionaries (en.ts, ko.ts, ja.ts, zh.ts, es.ts)
│   ├── store/              # Zustand state store + 40-step undo/redo
│   ├── components/         # Studio views (Canvas, Board, Scroll) & modals
│   ├── config/             # Site & repository metadata
│   └── types/              # Shared TypeScript interfaces
├── mcp/                    # Zero-dependency stdio MCP server (create/split/prompt tools)
├── skills/                 # Open Agent Skills (`frameiea-storyboard/SKILL.md`)
├── tests/                  # Automated verification
│   ├── unit/               # Vitest unit tests (schema, formats, ops, handoff, i18n)
│   └── e2e/                # Playwright end-to-end browser tests
└── .github/                # CI/CD workflows & non-developer issue forms
```

---

## 🧭 Architectural Rules

1. **`src/core/` stays 100% pure:** No `window`, `document`, or DOM imports — every core module is unit-testable in Node via `npm test`.
2. **`src/adapters/` isolates browser APIs:** IndexedDB persistence, PNG/ZIP/SRT/PDF rendering, and optional analytics live here.
3. **`src/i18n/locales/` enforces 100% key parity:** `en.ts` is the `MessageKey` source of truth; `tests/unit/i18n.test.ts` fails CI if any locale (`ko`, `ja`, `zh`, `es`) misses a key or placeholder.
