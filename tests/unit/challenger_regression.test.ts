import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderCutToCanvas } from '@/adapters/browserExport'
import {
  formatSrtTimestamp,
  formatTimecode,
  generateSnsCarouselCopy,
  generateSrtFromDoc,
  projectStoryForFormat,
  type FrameieaFormatId,
} from '@/core/formats'
import { formatAllCutsForExternalTool } from '@/core/handoff'
import {
  opDuplicateCut,
  opMergeWithNextCut,
  opSplitCut,
  opUpdateCutNarrative,
} from '@/core/ops'
import {
  createEmptyCut,
  createEmptyStoryboard,
  parseStoryboardDocument,
  reindexCuts,
  serializeStoryboardDocument,
} from '@/core/schema'
import { buildStampStrokes } from '@/core/stamps'
import type { StoryboardCut } from '@/types/storyboard'

describe('Gate 2 Challenger Regression Suite', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('1. AUF v2 Round-Trip & Corruption Probes', () => {
    it('preserves unknown passthrough keys across parse -> ops -> serialize -> re-parse', () => {
      const rawDoc = {
        formatVersion: 2,
        id: 'sb_pt_1',
        projectId: 'proj_pt_1',
        title: 'Passthrough Test',
        preset: 'standard',
        fps: 24,
        defaultAspectRatio: '16:9',
        docCustomMeta: { producer: 'ExternalStudio', rev: 12 },
        cuts: [
          {
            id: 'cut_pt_1',
            order: 9,
            cutCustomTag: 'alpha-tag',
            narrative: {
              action: 'First line of beat.\nSecond line of beat.',
              dialogue: 'Hold on!',
              narration: 'Narrator speaks.',
              sfx: 'Boom',
              caption: 'Cap 1',
              narrativeExtra: { beatWeight: 0.9 },
            },
            direction: {
              shotSize: 'MS',
              durationMs: 3000,
              directionExtra: 'anamorphic-50mm',
            },
            refs: [{ id: 'ref_1', title: 'Mira', customRefFlag: true }],
            visuals: {
              candidates: [],
              overlays: [
                {
                  id: 'ov_pt_1',
                  type: 'speech_bubble',
                  x: 50,
                  y: 30,
                  text: 'Hold on!',
                  overlayExtra: 'tail-left',
                },
              ],
              visualsExtra: 'layer-group-A',
            },
          },
          {
            id: 'cut_pt_2',
            order: 10,
            cutCustomTag: 'beta-tag',
            narrative: {
              action: 'Next scene action.',
              dialogue: '',
              narration: '',
              sfx: '',
              caption: '',
              narrativeExtra: { beatWeight: 0.4 },
            },
            direction: {
              shotSize: 'CU',
              durationMs: 2000,
              directionExtra: '85mm',
            },
            refs: [],
            visuals: {
              candidates: [],
              overlays: [],
              visualsExtra: 'layer-group-B',
            },
          },
        ],
        updatedAt: 1700000000000,
      }

      const p1 = parseStoryboardDocument(JSON.stringify(rawDoc))
      expect(p1.ok).toBe(true)
      if (!p1.ok) return

      // reindexCuts
      const reindexedDoc = { ...p1.doc, cuts: reindexCuts(p1.doc.cuts) }

      // opUpdateCutNarrative
      const updatedDoc = opUpdateCutNarrative(reindexedDoc, 'cut_pt_1', {
        caption: 'Updated Cap',
      })

      // opDuplicateCut
      const duplicatedDoc = opDuplicateCut(updatedDoc, 'cut_pt_1')
      expect(duplicatedDoc.cuts).toHaveLength(3)

      // opSplitCut on cut_pt_1 (2 lines -> splits cleanly)
      const splitRes = opSplitCut(duplicatedDoc, 'cut_pt_1')
      expect(splitRes.newCutId).toBeTruthy()
      expect(splitRes.doc.cuts).toHaveLength(4)

      // opMergeWithNextCut merges cut_pt_1 back with its split half
      const mergeRes = opMergeWithNextCut(splitRes.doc, 'cut_pt_1')
      expect(mergeRes.merged).toBe(true)
      expect(mergeRes.doc.cuts).toHaveLength(3)

      const serialized = serializeStoryboardDocument(mergeRes.doc)
      const p2 = parseStoryboardDocument(serialized)
      expect(p2.ok).toBe(true)
      if (!p2.ok) return

      const finalRaw = JSON.parse(serializeStoryboardDocument(p2.doc))
      expect(finalRaw.docCustomMeta).toEqual({ producer: 'ExternalStudio', rev: 12 })

      const c0 = finalRaw.cuts[0]
      expect(c0.cutCustomTag).toBe('alpha-tag')
      expect(c0.narrative.narrativeExtra).toEqual({ beatWeight: 0.9 })
      expect(c0.narrative.caption).toBe('Updated Cap')
      expect(c0.direction.directionExtra).toBe('anamorphic-50mm')
      expect(c0.refs[0].customRefFlag).toBe(true)
      expect(c0.visuals.visualsExtra).toBe('layer-group-A')
      expect(c0.visuals.overlays[0].overlayExtra).toBe('tail-left')

      // Duplicated cut also retained all passthrough keys
      const c1 = finalRaw.cuts[1]
      expect(c1.cutCustomTag).toBe('alpha-tag')
      expect(c1.narrative.narrativeExtra).toEqual({ beatWeight: 0.9 })
      expect(c1.direction.directionExtra).toBe('anamorphic-50mm')
      expect(c1.visuals.visualsExtra).toBe('layer-group-A')
      expect(c1.visuals.overlays[0].overlayExtra).toBe('tail-left')
    })

    it('gracefully rejects corrupt JSON, wrong formatVersion, missing fields, negative durations, and non-array cuts', () => {
      const base = {
        formatVersion: 2,
        id: 'sb_1',
        projectId: 'p_1',
        title: 'Valid',
        preset: 'standard',
        fps: 24,
        defaultAspectRatio: '16:9',
        cuts: [],
        updatedAt: 1700000000000,
      }

      const malformedCases: string[] = [
        '',
        '{bad json',
        'null',
        '123',
        '[]',
        '{}',
        JSON.stringify({ ...base, formatVersion: 1 }),
        JSON.stringify({ ...base, formatVersion: 99 }),
        JSON.stringify({ ...base, id: '' }),
        JSON.stringify({ ...base, projectId: undefined }),
        JSON.stringify({ ...base, title: undefined }),
        JSON.stringify({ ...base, preset: 'unknown_preset' }),
        JSON.stringify({ ...base, fps: 0 }),
        JSON.stringify({ ...base, fps: -24 }),
        JSON.stringify({ ...base, defaultAspectRatio: '21:9' }),
        JSON.stringify({ ...base, cuts: 'not-an-array' }),
        JSON.stringify({ ...base, cuts: {} }),
        JSON.stringify({ ...base, updatedAt: '2026-01-01' }),
        JSON.stringify({
          ...base,
          cuts: [
            {
              ...createEmptyCut(0),
              direction: { durationMs: -100 },
            },
          ],
        }),
        JSON.stringify({
          ...base,
          cuts: [
            {
              ...createEmptyCut(0),
              direction: { gutterAfterPx: -1 },
            },
          ],
        }),
      ]

      for (const payload of malformedCases) {
        expect(() => parseStoryboardDocument(payload)).not.toThrow()
        const res = parseStoryboardDocument(payload)
        expect(res.ok).toBe(false)
        if (!res.ok) {
          expect(res.reason.length).toBeGreaterThan(0)
        }
      }
    })
  })

  describe('2. Multi-Format Projection & Differential Probes', () => {
    it('projects a 4-cut story distinctly across all 5 formats while preserving true overrides and not locking inherited cuts', () => {
      const doc = createEmptyStoryboard('proj_multi', {
        title: '4-Cut Multi-Format Probe',
        preset: 'webtoon',
        defaultAspectRatio: 'webtoon',
        defaultGutterPx: 56,
      })

      doc.cuts = [
        // Inherited legacy ratio & gutter matching doc defaults (should adapt to every format)
        createEmptyCut(0, {
          narrative: { action: 'Opening beat.' },
          direction: { shotSize: 'EWS', aspectRatio: 'webtoon', gutterAfterPx: 56 },
        }),
        // Unset ratio & gutter & duration (should adapt to every format)
        createEmptyCut(1, {
          narrative: { action: 'Second beat.' },
          direction: { shotSize: 'MS' },
        }),
        // Custom ratio override (1:1 !== doc.defaultAspectRatio 'webtoon') + custom gutter
        createEmptyCut(2, {
          narrative: { action: 'Square insert beat.' },
          direction: { shotSize: 'CU', aspectRatio: '1:1', gutterAfterPx: 88, durationMs: 3200 },
        }),
        // Inherited ratio, custom duration
        createEmptyCut(3, {
          narrative: { action: 'Closing beat.' },
          direction: { shotSize: 'WS', durationMs: 1500 },
        }),
      ]

      const formats: FrameieaFormatId[] = ['webtoon', 'film', 'shorts', 'sns', 'animation']
      const projections = Object.fromEntries(
        formats.map((f) => [f, projectStoryForFormat(doc, f)]),
      ) as Record<FrameieaFormatId, ReturnType<typeof projectStoryForFormat>>

      // Distinct effectiveAspectRatio for inherited cuts across all 5 formats
      expect(projections.webtoon.cuts[0].effectiveAspectRatio).toBe('webtoon')
      expect(projections.film.cuts[0].effectiveAspectRatio).toBe('16:9')
      expect(projections.shorts.cuts[0].effectiveAspectRatio).toBe('9:16')
      expect(projections.sns.cuts[0].effectiveAspectRatio).toBe('1:1')
      expect(projections.animation.cuts[0].effectiveAspectRatio).toBe('4:3')

      // Inherited cuts are NEVER locked
      for (const f of formats) {
        expect(projections[f].cuts[0].hasCustomRatioOverride).toBe(false)
        expect(projections[f].cuts[1].hasCustomRatioOverride).toBe(false)
        // Custom override cut 2 stays 1:1 with 88px gutter across every format
        expect(projections[f].cuts[2].hasCustomRatioOverride).toBe(true)
        expect(projections[f].cuts[2].effectiveAspectRatio).toBe('1:1')
        expect(projections[f].cuts[2].effectiveGutterPx).toBe(88)
      }

      // Effective default durations & gutters vary by format
      expect(projections.webtoon.cuts[1].effectiveDurationMs).toBe(2500)
      expect(projections.webtoon.cuts[1].effectiveGutterPx).toBe(56)
      expect(projections.shorts.cuts[1].effectiveDurationMs).toBe(1800)
      expect(projections.shorts.cuts[1].effectiveGutterPx).toBe(32)
      expect(projections.sns.cuts[1].effectiveDurationMs).toBe(3000)
      expect(projections.sns.cuts[1].effectiveGutterPx).toBe(24)
      expect(projections.animation.cuts[1].effectiveDurationMs).toBe(2000)
      expect(projections.film.cuts[1].effectiveDurationMs).toBe(2500)

      // Cumulative timecode integrity
      expect(projections.shorts.cuts[0].timecodeStartMs).toBe(0)
      expect(projections.shorts.cuts[0].timecodeEndMs).toBe(1800)
      expect(projections.shorts.cuts[1].timecodeStartMs).toBe(1800)
      expect(projections.shorts.cuts[1].timecodeEndMs).toBe(3600)
      expect(projections.shorts.cuts[2].timecodeStartMs).toBe(3600)
      expect(projections.shorts.cuts[2].timecodeEndMs).toBe(6800)
      expect(projections.shorts.cuts[3].timecodeStartMs).toBe(6800)
      expect(projections.shorts.cuts[3].timecodeEndMs).toBe(8300)
      expect(projections.shorts.totalDurationMs).toBe(8300)

      // SNS slideBadge vs non-SNS
      expect(projections.sns.cuts.map((c) => c.slideBadge)).toEqual(['1/4', '2/4', '3/4', '4/4'])
      expect(projections.film.cuts[0].slideBadge).toBeUndefined()

      // Webtoon slice boundaries
      expect(projections.webtoon.sliceBoundariesPx).toEqual([1280, 2560, 3840])
    })

    it('formats SRT timestamps and timecodes accurately at boundary values', () => {
      expect(formatSrtTimestamp(-100)).toBe('00:00:00,000')
      expect(formatSrtTimestamp(0)).toBe('00:00:00,000')
      expect(formatSrtTimestamp(999)).toBe('00:00:00,999')
      expect(formatSrtTimestamp(1000)).toBe('00:00:01,000')
      expect(formatSrtTimestamp(3661005)).toBe('01:01:01,005')
      expect(formatTimecode(0)).toBe('00:00.0')
      expect(formatTimecode(61500)).toBe('01:01.5')
    })

    it('handles exact 1280px and 2560px webtoon slice boundaries without false positives and detects 1px crossings', () => {
      // At 800px basis width, webtoon (3:4) panel = 1067px.
      // Gutter = 213px -> panel 0 [0, 1067], panel 1 starts at 1280 [1280, 2347],
      // gutter 213px -> panel 2 starts at 2560 [2560, 3627].
      const exactDoc = createEmptyStoryboard('p_exact', {
        preset: 'webtoon',
        defaultAspectRatio: 'webtoon',
        defaultGutterPx: 56,
      })
      exactDoc.cuts = [
        createEmptyCut(0, { direction: { gutterAfterPx: 213 } }),
        createEmptyCut(1, { direction: { gutterAfterPx: 213 } }),
        createEmptyCut(2, { direction: { gutterAfterPx: 0 } }),
      ]
      const exactProj = projectStoryForFormat(exactDoc, 'webtoon')
      expect(exactProj.cuts[0].warnings).not.toContain('webtoon_slice_seam')
      expect(exactProj.cuts[1].warnings).not.toContain('webtoon_slice_seam')
      expect(exactProj.cuts[2].warnings).not.toContain('webtoon_slice_seam')
      expect(exactProj.sliceBoundariesPx).toEqual([1280, 2560])

      // Now nudge panel 0 gutter by -1px (212px) so panel 1 starts at 1279 and crosses 1280px;
      // and panel 1 gutter 213px -> panel 2 starts at 2559 and crosses 2560px!
      const crossDoc = createEmptyStoryboard('p_cross', {
        preset: 'webtoon',
        defaultAspectRatio: 'webtoon',
        defaultGutterPx: 56,
      })
      crossDoc.cuts = [
        createEmptyCut(0, { direction: { gutterAfterPx: 212 } }),
        createEmptyCut(1, { direction: { gutterAfterPx: 213 } }),
        createEmptyCut(2, { direction: { gutterAfterPx: 0 } }),
      ]
      const crossProj = projectStoryForFormat(crossDoc, 'webtoon')
      expect(crossProj.cuts[1].warnings).toContain('webtoon_slice_seam')
      expect(crossProj.cuts[2].warnings).toContain('webtoon_slice_seam')
      expect(crossProj.diagnostics.find((d) => d.cutIndex === 1)?.detail).toBe('1280px')
      expect(crossProj.diagnostics.find((d) => d.cutIndex === 2)?.detail).toBe('2560px')
    })

    it('enforces exact boundary thresholds for Shorts, SNS, Film, and empty 0-cut stories', () => {
      // Empty story
      const empty = createEmptyStoryboard('p_empty')
      expect(projectStoryForFormat(empty, 'webtoon').diagnostics).toEqual([
        { code: 'empty_story', severity: 'info' },
      ])

      // Shorts boundary: 3000ms hook OK, 60000ms total OK, y=71.9 OK, x=78&y=39 OK
      const shortsOk = createEmptyStoryboard('p_s_ok', { preset: 'shorts' })
      shortsOk.cuts = [
        createEmptyCut(0, {
          direction: { durationMs: 3000 },
          visuals: {
            candidates: [],
            overlays: [
              { id: 'o1', type: 'subtitle', x: 50, y: 71.9, text: 'Safe' },
              { id: 'o2', type: 'note', x: 78, y: 39, text: 'Safe top-right' },
            ],
          },
        }),
        createEmptyCut(1, { direction: { durationMs: 57000 } }),
      ]
      const shortsOkProj = projectStoryForFormat(shortsOk, 'shorts')
      expect(shortsOkProj.diagnostics).toEqual([])

      // Shorts boundary violation: 3001ms hook, 60001ms total, y=72 & x=78,y=40 HUD
      const shortsWarn = createEmptyStoryboard('p_s_warn', { preset: 'shorts' })
      shortsWarn.cuts = [
        createEmptyCut(0, {
          direction: { durationMs: 3001 },
          visuals: {
            candidates: [],
            overlays: [{ id: 'o1', type: 'subtitle', x: 50, y: 72, text: 'Bottom HUD' }],
          },
        }),
        createEmptyCut(1, {
          direction: { durationMs: 57000 },
          visuals: {
            candidates: [],
            overlays: [{ id: 'o2', type: 'note', x: 78, y: 40, text: 'Right rail' }],
          },
        }),
      ]
      const shortsWarnProj = projectStoryForFormat(shortsWarn, 'shorts')
      expect(shortsWarnProj.cuts[0].warnings).toContain('shorts_hook_too_long')
      expect(shortsWarnProj.cuts[0].warnings).toContain('shorts_hud_collision')
      expect(shortsWarnProj.cuts[1].warnings).toContain('shorts_hud_collision')
      expect(shortsWarnProj.diagnostics.some((d) => d.code === 'shorts_runtime_over_60s')).toBe(
        true,
      )

      // SNS boundary: 140 chars OK vs 141 chars dense
      const snsDoc = createEmptyStoryboard('p_sns')
      snsDoc.cuts = [
        createEmptyCut(0, { narrative: { action: 'a'.repeat(140) } }),
        createEmptyCut(1, { narrative: { action: 'b'.repeat(70), dialogue: 'c'.repeat(70) } }),
      ]
      const snsProj = projectStoryForFormat(snsDoc, 'sns')
      expect(snsProj.cuts[0].warnings).not.toContain('sns_text_dense')
      expect(snsProj.cuts[1].warnings).toContain('sns_text_dense')

      // Film boundary: case-insensitive shot size streak >= 3
      const filmDoc = createEmptyStoryboard('p_film')
      filmDoc.cuts = [
        createEmptyCut(0, { direction: { shotSize: 'cu' } }),
        createEmptyCut(1, { direction: { shotSize: 'CU' } }),
        createEmptyCut(2, { direction: { shotSize: ' cu ' } }),
        createEmptyCut(3, { direction: { shotSize: 'WS' } }),
      ]
      const filmProj = projectStoryForFormat(filmDoc, 'film')
      expect(filmProj.cuts[0].warnings).toEqual([])
      expect(filmProj.cuts[1].warnings).toEqual([])
      expect(filmProj.cuts[2].warnings).toEqual(['film_repeat_shot'])
      expect(filmProj.cuts[3].warnings).toEqual([])
    })
  })

  describe('3. AI Handoff & Story-First Export Probes', () => {
    it('outputs strict valid JSON for comfy_external with quotes, newlines, backslashes, and Korean/Unicode text', () => {
      const doc = createEmptyStoryboard('p_comfy_edge', {
        title: '네온 "골목" \\ Scene\nTest',
        preset: 'standard',
        defaultAspectRatio: '16:9',
        activeFormat: 'shorts',
        fps: 30,
        styleBible: {
          visualStyle: '수채화 "느와르" \\ lineart\nrim-light',
          negativePrompt: '워터마크, "text", C:\\bad\\font',
          genre: '스릴러 / Noir',
          continuityNotes: '비가 내리는\n젖은 트렌치코트 "유지"',
        },
        characterAnchors: [
          {
            id: 'char_k',
            title: '미라 "Mira"',
            type: 'Character',
            summary: '은발 단발\n검은 코트 \\ 우산',
          },
        ],
      })

      doc.cuts = [
        createEmptyCut(0, {
          narrative: {
            act: 'tension',
            action: '빗속에서 "누군가" 돌아본다.\n골목\\셔터 앞.',
            dialogue: '"거기 서!\n움직이지 마!"',
            narration: '시간이\\멈춘 듯했다.',
            sfx: '콰앙—"BOOM"',
          },
          refs: [
            {
              id: 'loc_1',
              title: '네온 "골목"',
              type: 'Location',
              summary: '젖은 아스팔트\\붉은 네온',
            },
          ],
        }),
      ]

      const rawJson = formatAllCutsForExternalTool(doc, 'comfy_external', { formatId: 'shorts' })
      expect(() => JSON.parse(rawJson)).not.toThrow()
      const parsed = JSON.parse(rawJson) as {
        title: string
        formatId: string
        cuts: Array<{
          aspectRatio: string
          positivePrompt: string
          negativePrompt: string
          dialogue: string
          narration: string
          sfx: string
          refs: Array<{ title: string; visual?: string }>
        }>
      }

      expect(parsed.title).toBe('네온 "골목" \\ Scene\nTest')
      expect(parsed.formatId).toBe('shorts')
      expect(parsed.cuts[0].aspectRatio).toBe('9:16')
      expect(parsed.cuts[0].positivePrompt).toContain('빗속에서 "누군가" 돌아본다.')
      expect(parsed.cuts[0].negativePrompt).toBe('워터마크, "text", C:\\bad\\font')
      expect(parsed.cuts[0].dialogue).toBe('거기 서!\n움직이지 마!')
      expect(parsed.cuts[0].narration).toBe('시간이\\멈춘 듯했다.')
      expect(parsed.cuts[0].sfx).toBe('콰앙—"BOOM"')
      expect(parsed.cuts[0].refs[0].title).toBe('미라 "Mira"')
      expect(parsed.cuts[0].refs[1].visual).toBe('젖은 아스팔트\\붉은 네온')
    })

    it('generates SRT and SNS Carousel Copy cleanly for Korean + English stories and empty stories', () => {
      const empty = createEmptyStoryboard('p_empty_exp', { title: '빈 스토리' })
      expect(generateSrtFromDoc(empty, 'film')).toBe('')
      expect(generateSnsCarouselCopy(empty, 'ko')).toContain('# 빈 스토리 (0 슬라이드)')
      expect(generateSnsCarouselCopy(empty, 'en')).toContain('# 빈 스토리 (0 Slides)')

      const bilingual = createEmptyStoryboard('p_bi', { title: 'Seoul Rain / 서울의 비' })
      bilingual.cuts = [
        createEmptyCut(0, {
          direction: { durationMs: 2000 },
          narrative: {
            action: 'Rain falls in Gangnam.',
            dialogue: '“잠깐만 기다려!”',
            caption: 'EP.01 오프닝',
          },
        }),
        // Silent visual-only cut (empty text) skipped in SRT while preserving timecode offset
        createEmptyCut(1, {
          direction: { durationMs: 1500 },
          narrative: { action: '', dialogue: '', narration: '', caption: '' },
        }),
        createEmptyCut(2, {
          direction: { durationMs: 2500 },
          narrative: {
            action: 'He opens the shutter.',
            narration: 'Everything began there.',
          },
        }),
      ]

      const srt = generateSrtFromDoc(bilingual, 'shorts')
      expect(srt).toBe(
        '1\n00:00:00,000 --> 00:00:02,000\n잠깐만 기다려!\nEP.01 오프닝\n\n' +
          '2\n00:00:03,500 --> 00:00:06,000\nEverything began there.\n',
      )

      const snsKo = generateSnsCarouselCopy(bilingual, 'ko')
      expect(snsKo).toContain('슬라이드 1/3')
      expect(snsKo).toContain('**헤드라인**: EP.01 오프닝')
      expect(snsKo).toContain('> “잠깐만 기다려!”')
      expect(snsKo).toContain('추천 캡션 & 해시태그')

      const snsEn = generateSnsCarouselCopy(bilingual, 'en')
      expect(snsEn).toContain('Slide 1/3')
      expect(snsEn).toContain('**Headline**: EP.01 오프닝')
      expect(snsEn).toContain('Caption & Hashtags')
    })

    it('renders Story-First zero-image cuts, filled polygon stamps, and all overlay types in renderCutToCanvas', async () => {
      const drawnText: string[] = []
      const fillCalls: unknown[] = []
      const strokeCalls: unknown[] = []

      const fakeCtx = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        font: '',
        textBaseline: 'alphabetic',
        textAlign: 'left',
        createLinearGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
        strokeRect: () => {},
        beginPath: () => {},
        roundRect: () => {},
        moveTo: () => {},
        lineTo: () => {},
        arcTo: () => {},
        closePath: () => {},
        fill: (arg?: unknown) => {
          fillCalls.push(arg)
        },
        stroke: (arg?: unknown) => {
          strokeCalls.push(arg)
        },
        save: () => {},
        restore: () => {},
        scale: () => {},
        measureText: (txt: string) => ({ width: txt.length * 8 }),
        fillText: (txt: string) => {
          drawnText.push(txt)
        },
        drawImage: () => {},
      }

      const fakeCanvas = {
        width: 0,
        height: 0,
        getContext: (kind: string) => (kind === '2d' ? fakeCtx : null),
      }

      vi.stubGlobal('document', {
        createElement: (tag: string) => (tag === 'canvas' ? { ...fakeCanvas } : {}),
      })
      vi.stubGlobal(
        'Path2D',
        class FakePath2D {
          d: string
          constructor(d: string) {
            this.d = d
          }
        },
      )

      const stampStrokes = buildStampStrokes('bust', '0 0 400 225')
      const legacyPathStroke = {
        id: 'stk_legacy',
        points: [],
        path: 'M10,10 L100,100',
        color: '#2563eb',
        width: 3,
      }

      const cut: StoryboardCut = createEmptyCut(0, {
        narrative: {
          act: 'climax',
          action: '네온 골목에서 주인공이 멈춰 선다.',
          dialogue: '여기가 끝이야.',
          narration: '비는 멈추지 않았다.',
          sfx: '우르릉—',
        },
        direction: {
          shotSize: 'CU',
          cameraAngle: 'Low',
          durationMs: 2200,
        },
        visuals: {
          candidates: [], // Zero images!
          sketch: {
            viewBox: '0 0 400 225',
            strokes: [...stampStrokes, legacyPathStroke],
          },
          overlays: [
            { id: 'ov_1', type: 'speech_bubble', x: 25, y: 25, text: 'Bubble' },
            { id: 'ov_2', type: 'narration_box', x: 50, y: 15, text: 'Narration' },
            { id: 'ov_3', type: 'subtitle', x: 50, y: 88, text: 'Subtitle' },
            { id: 'ov_4', type: 'note', x: 80, y: 20, text: 'Director Note' },
            { id: 'ov_5', type: 'arrow', x: 70, y: 50, text: 'Pan Right' },
            { id: 'ov_6', type: 'note', x: 50, y: 50, text: '   ' }, // empty should be skipped
          ],
        },
      })

      const canvas = await renderCutToCanvas(cut, 0, 3, 800, '#ffffff', 'film', 'ko')
      expect(canvas.width).toBe(800)
      expect(canvas.height).toBe(450) // 16:9

      // Story-First beat card text rendered
      expect(drawnText).toContain('BEAT #01')
      expect(drawnText).toContain('절정')
      expect(drawnText.some((t) => t.includes('네온 골목'))).toBe(true)
      expect(drawnText.some((t) => t.includes('여기가 끝이야.'))).toBe(true)
      expect(drawnText.some((t) => t.includes('비는 멈추지 않았다.'))).toBe(true)
      expect(drawnText).toContain('SFX: 우르릉—')

      // Stamp filled polygons invoked ctx.fill(Path2D), legacy path invoked ctx.stroke(Path2D)
      expect(fillCalls.some((arg) => arg !== undefined)).toBe(true)
      expect(strokeCalls.some((arg) => arg !== undefined)).toBe(true)

      // All 5 non-empty overlay types rendered
      expect(drawnText).toContain('Bubble')
      expect(drawnText).toContain('Narration')
      expect(drawnText).toContain('Subtitle')
      expect(drawnText).toContain('Director Note')
      expect(drawnText).toContain('Pan Right')

      // Empty-narrative zero-image cut renders tagline without throwing
      drawnText.length = 0
      const blankCut = createEmptyCut(1)
      await renderCutToCanvas(blankCut, 1, 3, 600, '#09090b', 'sns', 'en')
      expect(drawnText).toContain('BEAT #02')
      expect(drawnText.some((t) => t.includes('Story First'))).toBe(true)
    })
  })
})
