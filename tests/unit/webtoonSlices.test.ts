import { describe, expect, it } from 'vitest'
import { planWebtoonSlices } from '@/core/webtoonSlices'

describe('planWebtoonSlices', () => {
  it('draws every pixel row of every cut exactly once, at the right place', () => {
    const cuts = [
      { height: 1067, gutter: 56 },
      { height: 300, gutter: 0 },
      { height: 3000, gutter: 200 },
      { height: 1280, gutter: 13 },
    ]
    const slices = planWebtoonSlices(cuts, 1280)
    const covered = cuts.map(() => 0)
    slices.forEach((slice, i) => {
      for (const { cutIndex, y } of slice.parts) {
        const cutTop = cuts.slice(0, cutIndex).reduce((sum, c) => sum + c.height + c.gutter, 0)
        expect(i * 1280 + y).toBe(cutTop)
        covered[cutIndex] += Math.min(slice.height, y + cuts[cutIndex].height) - Math.max(0, y)
      }
    })
    expect(covered).toEqual(cuts.map((c) => c.height))
    expect(slices.reduce((sum, s) => sum + s.height, 0)).toBe(5916)
  })

  it('keeps slices at upload size however long the episode is', () => {
    const slices = planWebtoonSlices(
      Array.from({ length: 200 }, () => ({ height: 2133, gutter: 112 })),
      2560,
    )
    expect(slices).toHaveLength(176)
    expect(Math.max(...slices.map((s) => s.height))).toBe(2560)
    expect(slices.every((s) => s.parts.length > 0 && s.parts.length <= 3)).toBe(true)
  })

  it('returns no slices for an empty board', () => {
    expect(planWebtoonSlices([], 1280)).toEqual([])
  })
})
