import { describe, expect, it } from 'vitest'
import {
  addRationalTime,
  formatSmpteTimecode,
  fpsToRationalRate,
  framesToMs,
  fromOtioRationalTime,
  msToFrames,
  msToRationalTime,
  rationalRateToNumber,
  rationalTimeToMs,
  rescaledRationalTime,
  toOtioRationalTime,
  toOtioTimeRange,
} from '@/core/time'

describe('RationalTime & frame-accurate NLE timing (src/core/time.ts)', () => {
  it('maps cinema, broadcast, and NTSC drop-frame rates to exact rational fractions', () => {
    expect(fpsToRationalRate(24)).toEqual({ num: 24, den: 1 })
    expect(fpsToRationalRate(30)).toEqual({ num: 30, den: 1 })
    expect(fpsToRationalRate(23.976)).toEqual({ num: 24000, den: 1001 })
    expect(fpsToRationalRate(29.97)).toEqual({ num: 30000, den: 1001 })
    expect(fpsToRationalRate(59.94)).toEqual({ num: 60000, den: 1001 })
    expect(rationalRateToNumber({ num: 24000, den: 1001 })).toBeCloseTo(23.976023976, 6)
  })

  it('converts bidirectionally between milliseconds, frames, and OTIO RationalTime without drift', () => {
    expect(msToFrames(2500, 24)).toBe(60)
    expect(framesToMs(60, 24)).toBe(2500)

    const rt = msToRationalTime(1800, 30)
    expect(rt).toEqual({ value: 54, rate: 30 })
    expect(rationalTimeToMs(rt)).toBe(1800)

    const otioRt = toOtioRationalTime(rt)
    expect(otioRt).toEqual({ OTIO_SCHEMA: 'RationalTime.1', value: 54, rate: 30 })
    expect(fromOtioRationalTime(otioRt)).toEqual(rt)
    expect(fromOtioRationalTime({ value: 10, rate: 0 })).toBeNull()

    const otioRange = toOtioTimeRange({ startTime: { value: 0, rate: 24 }, duration: { value: 48, rate: 24 } })
    expect(otioRange.OTIO_SCHEMA).toBe('TimeRange.1')
    expect(otioRange.duration.value).toBe(48)
  })

  it('rescales and adds rational times across mixed frame rates and formats SMPTE timecodes', () => {
    expect(rescaledRationalTime({ value: 24, rate: 24 }, 30)).toEqual({ value: 30, rate: 30 })
    expect(addRationalTime({ value: 24, rate: 24 }, { value: 30, rate: 30 })).toEqual({
      value: 48,
      rate: 24,
    })

    expect(formatSmpteTimecode(0, 24)).toBe('00:00:00:00')
    expect(formatSmpteTimecode(24, 24)).toBe('00:00:01:00')
    expect(formatSmpteTimecode(24 * 61 + 12, 24)).toBe('00:01:01:12')
  })
})
