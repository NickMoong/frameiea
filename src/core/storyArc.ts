import type { Lang } from '@/i18n'
import type { StoryboardAct, StoryboardCut } from '@/types/storyboard'

export const STORY_ACT_ORDER: StoryboardAct[] = ['intro', 'event', 'tension', 'climax']

export const ACT_META: Record<
  StoryboardAct,
  {
    label: string
    labelKo: string
    barClass: string
    badgeClass: string
    borderClass: string
  }
> = {
  intro: {
    label: 'Intro',
    labelKo: '도입',
    barClass: 'bg-emerald-500 hover:bg-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-500/40',
  },
  event: {
    label: 'Event',
    labelKo: '전개',
    barClass: 'bg-sky-500 hover:bg-sky-400',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    borderClass: 'border-sky-500/40',
  },
  tension: {
    label: 'Tension',
    labelKo: '위기',
    barClass: 'bg-amber-500 hover:bg-amber-400',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    borderClass: 'border-amber-500/40',
  },
  climax: {
    label: 'Climax',
    labelKo: '절정',
    barClass: 'bg-rose-500 hover:bg-rose-400',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    borderClass: 'border-rose-500/40',
  },
}

const ACT_LABELS: Record<StoryboardAct, Record<Lang, string>> = {
  intro: { en: 'Intro', ko: '도입', ja: '導入', zh: '引入', es: 'Inicio' },
  event: { en: 'Event', ko: '전개', ja: '展開', zh: '发展', es: 'Desarrollo' },
  tension: { en: 'Tension', ko: '위기', ja: '危機', zh: '危机', es: 'Tensión' },
  climax: { en: 'Climax', ko: '절정', ja: '頂点', zh: '高潮', es: 'Clímax' },
}

export function getActLabel(act: StoryboardAct, lang: Lang): string {
  return ACT_LABELS[act]?.[lang] ?? ACT_META[act].label
}

export interface StoryArcStats {
  totalCuts: number
  totalDurationMs: number
  actCounts: Record<StoryboardAct, number>
}

export function computeStoryArcStats(
  cuts: StoryboardCut[],
  defaultDurationMs = 2500,
): StoryArcStats {
  const actCounts: Record<StoryboardAct, number> = {
    intro: 0,
    event: 0,
    tension: 0,
    climax: 0,
  }
  let totalDurationMs = 0

  for (const cut of cuts) {
    totalDurationMs += cut.direction.durationMs ?? defaultDurationMs
    if (cut.narrative.act) {
      actCounts[cut.narrative.act] += 1
    }
  }

  return {
    totalCuts: cuts.length,
    totalDurationMs,
    actCounts,
  }
}
