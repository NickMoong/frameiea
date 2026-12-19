import { describe, expect, it } from 'vitest'
import {
  PACING_MAX_MS,
  PACING_MIN_MS,
  estimateCutDurationMs,
  estimateSpokenMs,
  explainCutPacing,
  opAutoTimeCuts,
} from '@/core/pacing'
import { createEmptyCut, createEmptyStoryboard } from '@/core/schema'
import { parseScriptToCuts } from '@/core/scriptImport'

function cut(narrative: Record<string, string> = {}, shotSize = 'MS', extra: Record<string, unknown> = {}) {
  return createEmptyCut(0, { narrative, direction: { shotSize }, ...extra })
}

describe('estimateSpokenMs', () => {
  it('returns 0 for empty or whitespace text', () => {
    expect(estimateSpokenMs('')).toBe(0)
    expect(estimateSpokenMs('   \n  ')).toBe(0)
  })

  it('reads Korean at ~6 syllables per second', () => {
    // 13 Hangul syllables, no punctuation
    expect(estimateSpokenMs('이번엔절대로놓치지않을거야')).toBe(Math.round((13 / 6) * 1000))
  })

  it('reads English at ~2.7 words per second', () => {
    const ms = estimateSpokenMs('So it really came to this')
    expect(ms).toBe(Math.round((6 / 2.7) * 1000))
  })

  it('adds pauses for commas, internal sentence ends and ellipses but not the final period', () => {
    const plain = estimateSpokenMs('Wait I can explain')
    expect(estimateSpokenMs('Wait, I can explain.')).toBe(plain + 150)
    expect(estimateSpokenMs('Wait. I can explain.')).toBe(plain + 300)
    // "..." counts once as an ellipsis, never as three sentence ends
    expect(estimateSpokenMs('Wait... I can explain')).toBe(plain + 400)
  })

  it('adds a breath between separate lines', () => {
    const one = estimateSpokenMs('Go now')
    expect(Math.abs(estimateSpokenMs('Go now\nGo now') - (one * 2 + 250))).toBeLessThanOrEqual(1)
  })

  it('handles Japanese kana/kanji and Chinese', () => {
    expect(estimateSpokenMs('ありがとう')).toBe(Math.round((5 / 8) * 1000))
    expect(estimateSpokenMs('我们走吧')).toBe(Math.round((4 / 4.5) * 1000))
  })
})

describe('explainCutPacing', () => {
  it('uses the shot-size hold for silent cuts (wide lingers, close-up snaps)', () => {
    expect(estimateCutDurationMs(cut({}, 'EWS'))).toBe(3200)
    expect(estimateCutDurationMs(cut({}, 'MS'))).toBe(2000)
    expect(estimateCutDurationMs(cut({}, 'ECU'))).toBe(1300)
    expect(estimateCutDurationMs(cut({}, 'unknown'))).toBe(2000)
  })

  it('applies format tempo (shorts punchier, carousel slower)', () => {
    expect(estimateCutDurationMs(cut({}, 'MS'), { formatId: 'shorts' })).toBe(1600)
    expect(estimateCutDurationMs(cut({}, 'MS'), { formatId: 'sns' })).toBe(2400)
  })

  it('lets long dialogue drive the length past the visual hold', () => {
    const long = cut({
      dialogue: '처음부터 다 알고 있었어. 네가 그날 밤 거기 있었다는 것도, 왜 아무 말도 하지 않았는지도.',
    }, 'CU')
    const b = explainCutPacing(long)
    expect(b.drivenBy).toBe('speech')
    expect(b.suggestedMs).toBeGreaterThan(5000)
    expect(b.suggestedMs).toBeLessThan(10000)
    expect(b.suggestedMs % 100).toBe(0)
  })

  it('sums dialogue and narration with a gap between voices', () => {
    const d = explainCutPacing(cut({ dialogue: 'Not this time' }))
    const n = explainCutPacing(cut({ narration: 'There was no way back' }))
    const both = explainCutPacing(cut({ dialogue: 'Not this time', narration: 'There was no way back' }))
    // each solo value includes lead-in (250) + tail (450)
    expect(both.speechMs).toBe(d.speechMs + n.speechMs - 700 + 250)
  })

  it('gives richly described action extra dwell, capped', () => {
    const bare = estimateCutDurationMs(cut({ action: 'Door opens' }, 'WS'))
    const rich = estimateCutDurationMs(
      cut({ action: 'The rusted shutter slowly rises, spilling crimson light across the wet pavement as sirens echo in the distance' }, 'WS'),
    )
    expect(rich).toBeGreaterThan(bare)
    const huge = explainCutPacing(cut({ action: 'word '.repeat(500) }, 'WS'))
    expect(huge.visualMs).toBe(2600 + 1800)
  })

  it('adds a beat for SFX-only cuts', () => {
    expect(estimateCutDurationMs(cut({ sfx: 'BANG' }, 'MS'))).toBe(2300)
  })

  it('clamps to the configured range', () => {
    expect(estimateCutDurationMs(cut({ dialogue: 'word '.repeat(400) }))).toBe(PACING_MAX_MS)
    expect(estimateCutDurationMs(cut({}, 'ECU'), { formatId: 'shorts' })).toBe(Math.max(PACING_MIN_MS, 1000))
  })
})

describe('opAutoTimeCuts', () => {
  function doc() {
    const d = createEmptyStoryboard('p', { activeFormat: 'film' })
    d.cuts = [
      createEmptyCut(0, { id: 'a', direction: { shotSize: 'EWS' } }),
      createEmptyCut(1, { id: 'b', direction: { shotSize: 'CU', durationMs: 5000 } }),
      createEmptyCut(2, {
        id: 'c',
        direction: { shotSize: 'MS' },
        formatOverrides: { film: { durationMs: 900 } },
      }),
    ]
    return d
  }
  const byId = (d: ReturnType<typeof doc>) => Object.fromEntries(d.cuts.map((c) => [c.id, c]))

  it('fills untimed cuts and keeps hand-set durations by default', () => {
    const res = opAutoTimeCuts(doc(), 2500, { formatId: 'film' })
    const cuts = byId(res.doc)
    expect(cuts.a.direction.durationMs).toBe(3200)
    expect(cuts.a.direction.durationAutoMs).toBe(3200)
    expect(cuts.b.direction.durationMs).toBe(5000)
    expect(cuts.c.formatOverrides?.film?.durationMs).toBe(900)
    // a, plus c's untimed shared value (film still shows c's 900 ms override)
    expect(res.changedCount).toBe(2)
    expect(res.skippedManualCount).toBe(1) // b
    expect(res.totalBeforeMs).toBe(2500 + 5000 + 900)
    expect(res.totalAfterMs).toBe(3200 + 5000 + 900)
  })

  it('force re-times manual durations too, but never a per-format manual override', () => {
    const res = opAutoTimeCuts(doc(), 2500, { formatId: 'film', force: true })
    const cuts = byId(res.doc)
    expect(cuts.b.direction.durationMs).toBe(1600)
    expect(cuts.c.formatOverrides?.film?.durationMs).toBe(900)
  })

  it('refines auto values on re-run, and treats an edited auto value as manual', () => {
    const first = opAutoTimeCuts(doc(), 2500, { formatId: 'film' }).doc
    // Change the dialogue: the auto value should follow it.
    first.cuts[0] = { ...first.cuts[0], narrative: { ...first.cuts[0].narrative, dialogue: 'word '.repeat(30) } }
    const second = opAutoTimeCuts(first, 2500, { formatId: 'film' })
    expect(byId(second.doc).a.direction.durationMs).toBeGreaterThan(3200)
    // The user nudges it: now it is manual and survives another run.
    second.doc.cuts[0] = { ...second.doc.cuts[0], direction: { ...second.doc.cuts[0].direction, durationMs: 7000 } }
    const third = opAutoTimeCuts(second.doc, 2500, { formatId: 'film' })
    expect(byId(third.doc).a.direction.durationMs).toBe(7000)
  })

  it('stores non-neutral format tempo in a per-format override, not the shared duration', () => {
    const res = opAutoTimeCuts(doc(), 2500, { formatId: 'shorts', cutIds: ['a'] })
    const a = byId(res.doc).a
    expect(a.direction.durationMs).toBe(3200) // tempo-neutral, used by film/webtoon
    expect(a.formatOverrides?.shorts?.durationMs).toBe(2600) // 3200 × 0.8
    expect(a.formatOverrides?.shorts?.durationAutoMs).toBe(2600)
    expect(res.totalAfterMs - res.totalBeforeMs).toBe(2600 - 2500)
  })

  it('does not give a manually timed cut a tempo override in another format', () => {
    const res = opAutoTimeCuts(doc(), 2500, { formatId: 'shorts', cutIds: ['b'] })
    expect(res.changedCount).toBe(0)
    expect(res.skippedManualCount).toBe(1)
    expect(byId(res.doc).b.formatOverrides).toBeUndefined()
  })

  it('drops an auto override that becomes equal to the shared value', () => {
    const d = createEmptyStoryboard('p', { activeFormat: 'shorts' })
    d.cuts = [
      createEmptyCut(0, {
        id: 'x',
        narrative: { dialogue: 'word '.repeat(400) }, // clamps to max in every tempo
        direction: { shotSize: 'MS' },
        formatOverrides: { shorts: { durationMs: 1600, durationAutoMs: 1600, cropZoom: 2 } },
      }),
    ]
    const x = opAutoTimeCuts(d, 2500, { formatId: 'shorts' }).doc.cuts[0]
    expect(x.direction.durationMs).toBe(PACING_MAX_MS)
    expect(x.formatOverrides?.shorts).toEqual({ cropZoom: 2 })
  })

  it('onlyUntimed keeps explicit durations', () => {
    const res = opAutoTimeCuts(doc(), 2500, { formatId: 'film', onlyUntimed: true, force: true })
    expect(res.doc.cuts.map((c) => c.direction.durationMs)).toEqual([3200, 5000, undefined])
  })

  it('respects cutIds scope and returns the same doc when nothing changes', () => {
    const scoped = opAutoTimeCuts(doc(), 2500, { formatId: 'film', cutIds: ['a'] })
    expect(scoped.changedCount).toBe(1)
    const again = opAutoTimeCuts(scoped.doc, 2500, { formatId: 'film', cutIds: ['a'] })
    expect(again.changedCount).toBe(0)
    expect(again.doc).toBe(scoped.doc)
  })

  it('drops a stale frame count when it writes a new duration', () => {
    const d = doc()
    d.cuts[1] = { ...d.cuts[1], direction: { ...d.cuts[1].direction, durationFrames: 120 } }
    const b = byId(opAutoTimeCuts(d, 2500, { formatId: 'film', force: true }).doc).b
    expect(b.direction.durationFrames).toBeUndefined()
  })
})

describe('script import auto-timing', () => {
  const script = `[EWS] Rain-soaked neon alley at dawn.

[CU] [1.5s] Cold eyes.
"I knew it all along. Every single word you said that night was a lie."`

  it('keeps explicit [Ns] as manual and marks estimates as auto', () => {
    const cuts = parseScriptToCuts(script, undefined, { autoTime: true, formatId: 'film' })
    expect(cuts[0].direction.durationMs).toBeGreaterThanOrEqual(3200)
    expect(cuts[0].direction.durationAutoMs).toBe(cuts[0].direction.durationMs)
    expect(cuts[1].direction.durationMs).toBe(1500)
    expect(cuts[1].direction.durationAutoMs).toBeUndefined()
  })

  it('puts the Shorts tempo in a shorts override when importing in Shorts', () => {
    const film = parseScriptToCuts(script, undefined, { autoTime: true, formatId: 'film' })
    const shorts = parseScriptToCuts(script, undefined, { autoTime: true, formatId: 'shorts' })
    expect(shorts[0].direction.durationMs).toBe(film[0].direction.durationMs)
    expect(shorts[0].formatOverrides?.shorts?.durationMs).toBeLessThan(film[0].direction.durationMs!)
  })

  it('leaves durations unset by default (backward compatible)', () => {
    const cuts = parseScriptToCuts(script)
    expect(cuts[0].direction.durationMs).toBeUndefined()
  })
})
