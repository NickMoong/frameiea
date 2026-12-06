# Frameiea Design System — *"Director's Desk"*

Frameiea is a **story-first storyboard and webtoon studio** built to feel like a real, physical craft tool (a filmmaker's light table / comic director's desk), **not** a generic AI-generated SaaS template.

Every component, landing section, modal, and future PR must follow this specification.

---

## 1. Core Identity & Visual Metaphor

- **Metaphor**: Precision Storyboard Desk — crisp 1px structural hairlines, subtle corner crop marks (`⌜ ⌝`), tabular frame numbers (`01`, `3:4`, `00:02.0`), calm monochrome surfaces, and one disciplined brand accent.
- **Tone**: Quiet confidence, utilitarian clarity, zero hype. The user's story and frames are the hero; the chrome recedes.

---

## 2. Anti-Slop Rules (Strictly Forbidden)

To prevent generic "AI-slop" drift across future contributions, the following patterns are **explicitly banned**:

1. **No ambient neon blur blobs** (`blur-[120px]` purple/blue radial clouds behind headers or heroes).
2. **No gradient display text** (`bg-gradient-to-r ... bg-clip-text text-transparent`). Headlines use solid ink with deliberate contrast (`ink-primary` vs `ink-muted`).
3. **No decorative `Sparkles` (`✨`) icons** used as generic "feature" or "AI" decoration. Use functional domain icons (film frame, pen, layout, download) or clean typographic labels.
4. **No cookie-cutter SaaS card grids** (centered hero + 3 identical icon-in-box glass cards + centered glowing CTA box). Prefer editorial grids, hairline-divided index tables, and asymmetric split layouts.
5. **No accent color drift**: Never mix `indigo-*`, `violet-*`, `purple-*`, and `sky-*` randomly. Use the single **Ocean Cobalt** semantic accent (`brand` / `brand-hover` / `brand-subtle`).

---

## 3. Semantic Color Tokens

Defined in `src/index.css` as CSS custom properties and exposed in `tailwind.config.js`:

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--surface-canvas` (`bg-surface-canvas`) | `#f7f7f5` | `#0c0d10` | Page background, workspace backdrop |
| `--surface-panel` (`bg-surface-panel`) | `#ffffff` | `#121419` | Cards, sidebars, modals, stage chrome |
| `--surface-elevated` (`bg-surface-elevated`) | `#efefe9` | `#191c23` | Active pills, subtle hover surfaces, inputs |
| `--border-hairline` (`border-hairline`) | `#e4e4e0` | `#23262f` | Structural 1px dividers and panel edges |
| `--border-strong` (`border-strong`) | `#cfcfc9` | `#343946` | Interactive controls, focusable boundaries |
| `--ink-primary` (`text-ink-primary`) | `#111216` | `#f3f4f6` | Headlines, active labels, body content |
| `--ink-secondary` (`text-ink-secondary`) | `#4b505c` | `#9ca3af` | Descriptions, secondary labels |
| `--ink-muted` (`text-ink-muted`) | `#787e8c` | `#6b7280` | Frame metadata, timestamps, hints |
| `--brand` (`bg-brand` / `text-brand`) | `#2563eb` | `#3b82f6` | Primary CTA, active selection, logo accent |
| `--brand-hover` (`hover:bg-brand-hover`) | `#1d4ed8` | `#2563eb` | Primary button hover |
| `--brand-subtle` (`bg-brand-subtle`) | `rgba(37, 99, 235, 0.08)` | `rgba(59, 130, 246, 0.14)` | Selected states, active nav pills |

Semantic status colors are strictly functional:
- **Saved / Healthy**: Emerald (`#10b981`)
- **Format Warning**: Amber (`#f59e0b`)
- **Destructive / Error**: Red (`#ef4444`)

---

## 4. Typography & Rhythm

- **Primary Sans**: `'Inter', 'Pretendard', system-ui, -apple-system, sans-serif`
- **Monospace Metadata**: `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`
- **Tabular Numerals**: Always apply `tabular-nums` to cut numbers (`#01`), aspect ratios (`3:4`, `9:16`), and timecodes (`00:12.5`).
- **Editorial Alignment**: Landing sections use **left-aligned structural grids** anchored to a consistent max-width container (`max-w-6xl`) with visible hairline rails, rather than floating centered text blocks.

---

## 5. Geometry, Elevation & Motifs

- **Radii**:
  - Major containers / stage frames: `rounded-xl` (`12px`)
  - Controls / buttons / inputs: `rounded-lg` (`8px`)
  - Metadata tags / ratio badges: `rounded` (`4px`)
- **Elevation**: Prefer crisp `1px solid var(--border-hairline)` separation over heavy blurred drop shadows.
- **Signature Motif — Frame Crop Marks**: Key showcase frames may use subtle 1px corner registration ticks (`12px` L-brackets in `--border-strong`) reminiscent of camera viewfinders and storyboard sheets.

---

## 6. Recommended Craft Stack for Future Polish

To keep elevating Frameiea into a truly iconic indie studio product:

1. **Typography**: Bundle or load **Pretendard Variable** (Korean/Latin) + **JetBrains Mono** (frame metadata/timecodes) so Korean and English typography look equally razor-sharp on Windows and macOS.
2. **Custom Domain Iconography**: Gradually replace generic icons in the studio toolbar with custom 1.5px-stroke SVG icons for storyboard-specific concepts (cut, speech bubble, webtoon slice seam, camera framing, animatic).
3. **Interactive Real-Data Demo**: Allow visitors on the landing page to test a 1-click "Paste sample script → split into 3 cuts" micro-preview or jump straight into curated starter boards (`?template=...`).
4. **Motion Discipline**: Only functional, snappy transitions (`150ms cubic-bezier(0.2, 0, 0, 1)`). Zero floating bounce/pulse animations on static UI.
5. **Storybook / Visual Regression**: Keep Playwright screenshot baselines per release so layout drift is caught before shipping.
