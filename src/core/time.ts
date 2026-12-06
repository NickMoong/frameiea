/**
 * Pure rational time & frame-accurate NLE timing helpers (OTIO `opentime`-compatible).
 *
 * Eliminates cumulative millisecond float drift across broadcast/cinema frame rates
 * such as 23.976 (24000/1001), 24, 25, 29.97 (30000/1001), 30, 59.94, and 60 fps.
 * Zero DOM dependencies — runs identically in browsers and Node.
 */

export interface RationalFrameRate {
  num: number
  den: number
}

export interface RationalTime {
  value: number
  rate: number
}

export interface TimeRange {
  startTime: RationalTime
  duration: RationalTime
}

export interface OtioRationalTime {
  OTIO_SCHEMA: 'RationalTime.1'
  value: number
  rate: number
}

export interface OtioTimeRange {
  OTIO_SCHEMA: 'TimeRange.1'
  start_time: OtioRationalTime
  duration: OtioRationalTime
}

const KNOWN_NTSC_RATES: Array<{ approx: number; rational: RationalFrameRate }> = [
  { approx: 23.976, rational: { num: 24000, den: 1001 } },
  { approx: 29.97, rational: { num: 30000, den: 1001 } },
  { approx: 47.952, rational: { num: 48000, den: 1001 } },
  { approx: 59.94, rational: { num: 60000, den: 1001 } },
  { approx: 119.88, rational: { num: 120000, den: 1001 } },
]

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a))
  let y = Math.abs(Math.round(b))
  while (y !== 0) {
    const t = x % y
    x = y
    y = t
  }
  return x || 1
}

export function normalizeRationalFrameRate(rate: RationalFrameRate): RationalFrameRate {
  const safeNum = Number.isFinite(rate.num) && rate.num > 0 ? Math.round(rate.num) : 24
  const safeDen = Number.isFinite(rate.den) && rate.den > 0 ? Math.round(rate.den) : 1
  const divisor = gcd(safeNum, safeDen)
  return { num: safeNum / divisor, den: safeDen / divisor }
}

/** Convert a numeric FPS value to a canonical rational frame rate (recognizing NTSC drop-frame rates). */
export function fpsToRationalRate(fps: number): RationalFrameRate {
  if (!Number.isFinite(fps) || fps <= 0) {
    return { num: 24, den: 1 }
  }
  if (Number.isInteger(fps)) {
    return { num: fps, den: 1 }
  }
  for (const entry of KNOWN_NTSC_RATES) {
    if (Math.abs(fps - entry.approx) < 0.005) {
      return { ...entry.rational }
    }
  }
  const scaledNum = Math.round(fps * 1000)
  return normalizeRationalFrameRate({ num: scaledNum, den: 1000 })
}

export function rationalRateToNumber(rate: RationalFrameRate): number {
  if (!rate || !Number.isFinite(rate.num) || !Number.isFinite(rate.den) || rate.den <= 0 || rate.num <= 0) {
    return 24
  }
  return rate.num / rate.den
}

export function msToFrames(ms: number, rate: number): number {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 24
  return Math.round((safeMs * safeRate) / 1000)
}

export function framesToMs(frames: number, rate: number): number {
  const safeFrames = Number.isFinite(frames) ? Math.max(0, frames) : 0
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 24
  return Math.round((safeFrames / safeRate) * 1000)
}

export function msToRationalTime(ms: number, rate: number): RationalTime {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 24
  return {
    value: msToFrames(ms, safeRate),
    rate: safeRate,
  }
}

export function rationalTimeToMs(rt: RationalTime): number {
  const safeValue = Number.isFinite(rt.value) ? Math.max(0, rt.value) : 0
  const safeRate = Number.isFinite(rt.rate) && rt.rate > 0 ? rt.rate : 24
  return Math.round((safeValue / safeRate) * 1000)
}

export function rescaledRationalTime(rt: RationalTime, targetRate: number): RationalTime {
  const safeTarget = Number.isFinite(targetRate) && targetRate > 0 ? targetRate : 24
  const safeRate = Number.isFinite(rt.rate) && rt.rate > 0 ? rt.rate : safeTarget
  if (Math.abs(safeRate - safeTarget) < 1e-6) {
    return { value: rt.value, rate: safeTarget }
  }
  return {
    value: Math.round((rt.value / safeRate) * safeTarget),
    rate: safeTarget,
  }
}

export function addRationalTime(a: RationalTime, b: RationalTime): RationalTime {
  const alignedB = rescaledRationalTime(b, a.rate)
  return {
    value: a.value + alignedB.value,
    rate: a.rate,
  }
}

export function toOtioRationalTime(rt: RationalTime): OtioRationalTime {
  return {
    OTIO_SCHEMA: 'RationalTime.1',
    value: rt.value,
    rate: rt.rate,
  }
}

export function toOtioTimeRange(range: TimeRange): OtioTimeRange {
  return {
    OTIO_SCHEMA: 'TimeRange.1',
    start_time: toOtioRationalTime(range.startTime),
    duration: toOtioRationalTime(range.duration),
  }
}

export function fromOtioRationalTime(raw: unknown): RationalTime | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.value !== 'number' || typeof obj.rate !== 'number') return null
  if (!Number.isFinite(obj.value) || !Number.isFinite(obj.rate) || obj.rate <= 0) return null
  return { value: obj.value, rate: obj.rate }
}

export function formatSmpteTimecode(frames: number, fps: number): string {
  const nominalFps = Math.max(1, Math.round(Number.isFinite(fps) && fps > 0 ? fps : 24))
  const totalFrames = Math.max(0, Math.round(Number.isFinite(frames) ? frames : 0))
  const ff = totalFrames % nominalFps
  const totalSeconds = Math.floor(totalFrames / nominalFps)
  const ss = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const mm = totalMinutes % 60
  const hh = Math.floor(totalMinutes / 60)
  return [hh, mm, ss, ff].map((v) => String(v).padStart(2, '0')).join(':')
}
