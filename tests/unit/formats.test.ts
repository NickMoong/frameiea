import { describe, expect, it } from 'vitest'
import {
  computeAnimaticRhythmSummary,
  FRAMEIEA_FORMATS,
  generateSnsCarouselCopy,
  generateSrtFromDoc,
  getRecommendedExportIds,
  inferFormatFromDoc,
  nudgeCutDurationMs,
  projectStoryForFormat,
} from '@/core/formats'
import { getStarterTemplateDisplay, STARTER_TEMPLATES } from '@/core/templates'
import { SUPPORTED_LANGS } from '@/i18n'
import { createPresetDocument } from '@/core/presets'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'
import { parseScriptToCuts } from '@/core/scriptImport'

describe('Multi-format engine & projection SSOT', () => {
  it('deterministically infers format from activeFormat and legacy AUF v2 fields', () => {
    expect(inferFormatFromDoc({ activeFormat: 'sns', preset: 'webtoon', defaultAspectRatio: 'webtoon' })).toBe('sns')
    expect(inferFormatFromDoc({ preset: 'webtoon', defaultAspectRatio: 'webtoon' })).toBe('webtoon')
    expect(inferFormatFromDoc({ preset: 'shorts', defaultAspectRatio: '9:16' })).toBe('shorts')
    expect(inferFormatFromDoc({ preset: 'animation', defaultAspectRatio: '4:3' })).toBe('animation')
    expect(inferFormatFromDoc({ preset: 'standard', defaultAspectRatio: '1:1' })).toBe('sns')
    expect(inferFormatFromDoc({ preset: 'standard', defaultAspectRatio: '16:9' })).toBe('film')
    expect(inferFormatFromDoc({ preset: 'standard', defaultAspectRatio: '4:3' })).toBe('animation')
  })

  it('createPresetDocument and parseScriptToCuts do not pre-stamp aspectRatio or gutterAfterPx', () => {
    for (const fmt of FRAMEIEA_FORMATS) {
      const doc = createPresetDocument(fmt.id, undefined, 'en')
      expect(doc.activeFormat).toBe(fmt.id)
      for (const cut of doc.cuts) {
        expect(cut.direction.aspectRatio).toBeUndefined()
        expect(cut.direction.gutterAfterPx).toBeUndefined()
      }
    }

    const parsed = parseScriptToCuts('[EWS] [2.0s] Alley scene.\n"Go!"\n\n[CU] Close up without duration.', 'webtoon')
    expect(parsed).toHaveLength(2)
    expect(parsed[0].direction.aspectRatio).toBeUndefined()
    expect(parsed[0].direction.gutterAfterPx).toBeUndefined()
    expect(parsed[0].direction.durationMs).toBe(2000)
    expect(parsed[1].direction.durationMs).toBeUndefined()
  })

  it('projects inherited legacy cuts to target format while preserving true custom overrides', () => {
    const doc = createEmptyStoryboard('p1', {
      preset: 'webtoon',
      defaultAspectRatio: 'webtoon',
      defaultGutterPx: 56,
    })
    doc.cuts = [
      // Legacy inherited values matching doc defaults
      createEmptyCut(0, { direction: { aspectRatio: 'webtoon', gutterAfterPx: 56 }, narrative: { action: 'Beat 1' } }),
      // True custom override differing from doc defaults
      createEmptyCut(1, { direction: { aspectRatio: '16:9', gutterAfterPx: 120 }, narrative: { action: 'Beat 2' } }),
      // Unset values
      createEmptyCut(2, { narrative: { action: 'Beat 3' } }),
    ]

    const filmProj = projectStoryForFormat(doc, 'film')
    expect(filmProj.cuts[0].hasCustomRatioOverride).toBe(false)
    expect(filmProj.cuts[0].effectiveAspectRatio).toBe('16:9')
    expect(filmProj.cuts[0].effectiveGutterPx).toBe(32)

    expect(filmProj.cuts[1].hasCustomRatioOverride).toBe(true)
    expect(filmProj.cuts[1].effectiveAspectRatio).toBe('16:9')
    expect(filmProj.cuts[1].effectiveGutterPx).toBe(120)

    const shortsProj = projectStoryForFormat(doc, 'shorts')
    expect(shortsProj.cuts[0].effectiveAspectRatio).toBe('9:16')
    expect(shortsProj.cuts[1].hasCustomRatioOverride).toBe(true)
    expect(shortsProj.cuts[1].effectiveAspectRatio).toBe('16:9')
    expect(shortsProj.cuts[2].effectiveAspectRatio).toBe('9:16')
    expect(shortsProj.cuts[2].effectiveDurationMs).toBe(1800)
  })

  it('detects webtoon 1280px slice seams and computes webtoon height & boundaries', () => {
    const doc = createEmptyStoryboard('p1', { preset: 'webtoon' })
    // At 800px width, 3:4 panel is 1067px tall. With 56px gutter:
    // Cut 0: [0, 1067], nextY = 1123
    // Cut 1: [1123, 2190] -> straddles 1280px seam!
    doc.cuts = [
      createEmptyCut(0, { narrative: { action: 'Panel 1' } }),
      createEmptyCut(1, { narrative: { action: 'Panel 2' } }),
    ]
    const proj = projectStoryForFormat(doc, 'webtoon')
    expect(proj.totalWebtoonHeightPx).toBeGreaterThan(2000)
    expect(proj.sliceBoundariesPx).toEqual([1280])
    expect(proj.cuts[0].warnings).not.toContain('webtoon_slice_seam')
    expect(proj.cuts[1].warnings).toContain('webtoon_slice_seam')
    expect(proj.diagnostics.some((d) => d.code === 'webtoon_slice_seam' && d.cutIndex === 1)).toBe(true)
  })

  it('detects shorts hook > 3s, runtime > 60s, and HUD overlay collision', () => {
    const doc = createEmptyStoryboard('p1', { preset: 'shorts' })
    doc.cuts = [
      createEmptyCut(0, {
        direction: { durationMs: 4200 },
        narrative: { action: 'Slow intro' },
        visuals: {
          candidates: [],
          overlays: [{ id: 'ov_1', type: 'subtitle', x: 50, y: 82, text: 'Blocked by caption UI' }],
        },
      }),
      createEmptyCut(1, {
        direction: { durationMs: 58000 },
        narrative: { action: 'Long middle' },
      }),
    ]
    const proj = projectStoryForFormat(doc, 'shorts')
    const codes = proj.diagnostics.map((d) => d.code)
    expect(codes).toContain('shorts_hook_too_long')
    expect(codes).toContain('shorts_hud_collision')
    expect(codes).toContain('shorts_runtime_over_60s')
  })

  it('detects SNS slide badges, text density, Film repeated shots, and empty story', () => {
    const emptyDoc = createEmptyStoryboard('p0')
    expect(projectStoryForFormat(emptyDoc, 'film').diagnostics[0]?.code).toBe('empty_story')

    const doc = createEmptyStoryboard('p1')
    doc.cuts = [
      createEmptyCut(0, { direction: { shotSize: 'CU' }, narrative: { action: 'A'.repeat(160) } }),
      createEmptyCut(1, { direction: { shotSize: 'CU' }, narrative: { action: 'Short' } }),
      createEmptyCut(2, { direction: { shotSize: 'CU' }, narrative: { action: 'Short 2' } }),
    ]

    const snsProj = projectStoryForFormat(doc, 'sns')
    expect(snsProj.cuts.map((c) => c.slideBadge)).toEqual(['1/3', '2/3', '3/3'])
    expect(snsProj.cuts[0].warnings).toContain('sns_text_dense')

    const filmProj = projectStoryForFormat(doc, 'film')
    expect(filmProj.cuts[2].warnings).toContain('film_repeat_shot')

    const snsCopy = generateSnsCarouselCopy(doc, 'en')
    expect(snsCopy).toContain('Slide 1/3')
  })

  it('generates valid timed SRT subtitles from projected format durations', () => {
    const doc = createEmptyStoryboard('p1', { preset: 'shorts' })
    doc.cuts = [
      createEmptyCut(0, {
        direction: { durationMs: 1500 },
        narrative: { action: 'Opening', dialogue: '"Wait right there!"' },
      }),
      createEmptyCut(1, {
        direction: { durationMs: 2500 },
        narrative: { action: 'Reveal', narration: 'Everything changed.' },
      }),
    ]
    const srt = generateSrtFromDoc(doc, 'shorts')
    expect(srt).toContain('1\n00:00:00,000 --> 00:00:01,500\nWait right there!')
    expect(srt).toContain('2\n00:00:01,500 --> 00:00:04,000\nEverything changed.')
  })

  it('returns niche-aligned recommended exports for every supported format', () => {
    for (const fmt of FRAMEIEA_FORMATS) {
      const ids = getRecommendedExportIds(fmt.id)
      expect(ids.length).toBeGreaterThanOrEqual(4)
    }
    expect(getRecommendedExportIds('webtoon')).toContain('webtoon_800')
    expect(getRecommendedExportIds('webtoon')).toContain('remix_sheet')
    expect(getRecommendedExportIds('film')).toEqual([
      'animatic_video',
      'otio',
      'ai_tab_shortcut',
      'remix_sheet',
    ])
    expect(getRecommendedExportIds('shorts')).toEqual([
      'animatic_video',
      'srt',
      'capcut',
      'ai_tab_shortcut',
    ])
  })

  it('nudges cut durations cleanly within safe bounds and computes live animatic rhythm telemetry', () => {
    expect(nudgeCutDurationMs(2500, 500)).toBe(3000)
    expect(nudgeCutDurationMs(2500, -500)).toBe(2000)
    expect(nudgeCutDurationMs(400, -500)).toBe(300)
    expect(nudgeCutDurationMs(29800, 500)).toBe(30000)
    expect(nudgeCutDurationMs(Number.NaN, 500)).toBe(3000)

    const shortsDoc = createEmptyStoryboard('p_shorts', { preset: 'shorts' })
    shortsDoc.cuts = [
      createEmptyCut(0, { direction: { durationMs: 2000 }, narrative: { action: 'Hook' } }),
      createEmptyCut(1, { direction: { durationMs: 3000 }, narrative: { action: 'Body' } }),
    ]
    const healthySummary = computeAnimaticRhythmSummary(projectStoryForFormat(shortsDoc, 'shorts'))
    expect(healthySummary.hookStatus).toBe('ok')
    expect(healthySummary.runtimeCapStatus).toBe('ok')
    expect(healthySummary.averageCutDurationMs).toBe(2500)
    expect(healthySummary.healthy).toBe(true)

    shortsDoc.cuts[0].direction.durationMs = 4500
    const warnSummary = computeAnimaticRhythmSummary(projectStoryForFormat(shortsDoc, 'shorts'))
    expect(warnSummary.hookStatus).toBe('warn')
    expect(warnSummary.healthy).toBe(false)
    expect(warnSummary.warningCount).toBeGreaterThanOrEqual(1)

    const emptySummary = computeAnimaticRhythmSummary(
      projectStoryForFormat(createEmptyStoryboard('p_empty'), 'film'),
    )
    expect(emptySummary.cutCount).toBe(0)
    expect(emptySummary.hookStatus).toBe('none')
    expect(emptySummary.healthy).toBe(false)
  })

  it('localizes all 1-click starter template displays across all 5 languages', () => {
    for (const tpl of STARTER_TEMPLATES) {
      for (const lang of SUPPORTED_LANGS) {
        const display = getStarterTemplateDisplay(tpl, lang.code)
        expect(display.title.trim().length).toBeGreaterThan(0)
        expect(display.shortTitle.trim().length).toBeGreaterThan(0)
        expect(display.badge.trim().length).toBeGreaterThan(0)
        expect(display.description.trim().length).toBeGreaterThan(0)
      }
    }
  })
})
