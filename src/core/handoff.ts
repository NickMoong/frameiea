import { resolveCellRefs, type EncyRefSource } from '@/core/cellRefs'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import type {
  StoryboardAspectRatio,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

export type ExternalHandoffTarget =
  | 'midjourney'
  | 'kling_video'
  | 'runway_video'
  | 'veo_video'
  | 'comfy_external'
  | 'generic'

export interface FormatExternalCutOptions {
  genre?: string
  liveEntries?: EncyRefSource[]
  defaultAspectRatio?: StoryboardAspectRatio
}

const MJ_ASPECT_MAP: Record<StoryboardAspectRatio, string> = {
  '16:9': '16:9',
  '9:16': '9:16',
  '4:3': '4:3',
  '1:1': '1:1',
  webtoon: '2:3',
}

export function formatCutForExternalTool(
  cut: StoryboardCut,
  cutIndex: number,
  target: ExternalHandoffTarget,
  opts: FormatExternalCutOptions = {},
): string {
  const cutCode = `CUT_${String(cutIndex + 1).padStart(3, '0')}`
  const ratio = cut.direction.aspectRatio ?? opts.defaultAspectRatio ?? '4:3'
  const resolvedRefs = resolveCellRefs(cut.refs, opts.liveEntries ?? [])
  const visualSummary = resolvedRefs
    .map((r) => (r.summary ? `${r.title}: ${r.summary}` : r.title))
    .filter(Boolean)
    .join(' | ')
  const cameraDesc = [cut.direction.shotSize, cut.direction.cameraAngle, cut.direction.cameraMove]
    .filter(Boolean)
    .join(', ')
  const sceneCore = cut.externalBrief?.trim() || cut.narrative.action.trim() || '(No scene description)'
  const durationSec = ((cut.direction.durationMs ?? 3000) / 1000).toFixed(1)

  if (target === 'midjourney') {
    const pieces = [cameraDesc, sceneCore, visualSummary, opts.genre ? `${opts.genre} mood` : '']
      .filter(Boolean)
      .join(', ')
    return `[${cutCode}] ${pieces} --ar ${MJ_ASPECT_MAP[ratio] ?? '4:3'} --v 6.1`
  }

  if (target === 'kling_video') {
    const headerMeta = typeof cut.direction.durationMs === 'number'
      ? `[${cutCode}] (${durationSec}s · ${ratio})`
      : `[${cutCode}] (${ratio} · Image/Text-to-Video Prompt)`
    const cleanDial = stripOuterDialogueQuotes(cut.narrative.dialogue)
    return [
      headerMeta,
      `Scene/Action: ${sceneCore}`,
      cameraDesc ? `Camera & Shot: ${cameraDesc}` : 'Camera & Shot: subtle natural movement matching scene framing',
      visualSummary ? `Subject Refs: ${visualSummary}` : '',
      cleanDial ? `Dialogue Cue: "${cleanDial}"` : '',
      !cut.direction.cameraMove ? 'Motion Note: keep character appearance consistent with attached reference' : '',
    ].filter(Boolean).join('\n')
  }

  if (target === 'runway_video') {
    const motion = cut.direction.cameraMove || 'smooth cinematic camera motion'
    return [
      `[${cutCode}] (${durationSec}s · ${ratio})`,
      `${cameraDesc ? `${cameraDesc}, ` : ''}${sceneCore}${visualSummary ? `, ${visualSummary}` : ''}`,
      `Camera Movement: ${motion}`,
    ].join('\n')
  }

  if (target === 'veo_video') {
    const cleanDial = stripOuterDialogueQuotes(cut.narrative.dialogue)
    return [
      `[${cutCode}] (${durationSec}s · ${ratio})`,
      `Shot: ${cameraDesc || 'Medium shot'} — ${sceneCore}`,
      visualSummary ? `Subjects: ${visualSummary}` : '',
      cleanDial ? `Spoken Line: "${cleanDial}"` : '',
      cut.narrative.sfx ? `Audio/SFX: ${cut.narrative.sfx}` : '',
    ].filter(Boolean).join('\n')
  }

  if (target === 'comfy_external') {
    return JSON.stringify({
      cut: cutCode,
      aspectRatio: ratio,
      positiveBrief: [cameraDesc, sceneCore, visualSummary].filter(Boolean).join(', '),
      dialogue: cut.narrative.dialogue || undefined,
      durationMs: cut.direction.durationMs ?? 3000,
      refs: resolvedRefs.map((r) => ({ title: r.title, type: r.type, visual: r.summary })),
    }, null, 2)
  }

  return [
    `[${cutCode}] ${cameraDesc ? `(${cameraDesc}) ` : ''}${sceneCore}`,
    cut.narrative.dialogue ? `Dialogue: ${cut.narrative.dialogue}` : '',
    visualSummary ? `Refs: ${visualSummary}` : '',
  ].filter(Boolean).join('\n')
}

export function formatAllCutsForExternalTool(
  doc: StoryboardDocument,
  target: ExternalHandoffTarget,
  liveEntries: EncyRefSource[] = [],
): string {
  return doc.cuts
    .map((cut, idx) =>
      formatCutForExternalTool(cut, idx, target, {
        liveEntries,
        defaultAspectRatio: doc.defaultAspectRatio,
      }),
    )
    .join('\n\n')
}

export function matchFilenameToCutIndex(filename: string, totalCuts: number): number | null {
  if (!filename || totalCuts <= 0) return null
  const stem = filename.replace(/\.[^.]+$/, '')
  const explicitMatch = stem.match(/(?:^|[_\-\s])(?:cut|scene|panel|shot|c)[_\-\s]?0*(\d+)/i)
  const leadingMatch = stem.match(/^0*(\d+)(?:[_\-\s]|$)/)
  const trailingMatch = stem.match(/[_\-\s]0*(\d+)$/)
  const rawNum = explicitMatch?.[1] ?? leadingMatch?.[1] ?? trailingMatch?.[1]
  if (!rawNum) return null
  const idx = Number.parseInt(rawNum, 10) - 1
  if (Number.isNaN(idx) || idx < 0 || idx >= totalCuts) return null
  return idx
}
