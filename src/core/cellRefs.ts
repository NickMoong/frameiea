/**
 * Pure CellRef helpers for Frameiea (AUF v2 standalone character/location reference utilities).
 */
export interface CellRef {
  id: string
  title: string
  type?: string
  summary?: string
}

export interface EncyRefSource {
  id: string
  title: string
  type?: string
  summary?: string
  content?: string
}

export type RefKind = 'character' | 'place' | 'other'

export function refKind(type?: string): RefKind {
  if (type === '인물' || type === '캐릭터' || type === 'Character') return 'character'
  if (type === '장소' || type === '배경' || type === 'Location') return 'place'
  return 'other'
}

export function addCellRef(list: CellRef[], next: CellRef): CellRef[] {
  if (list.some((r) => r.id === next.id)) return list
  return [...list, next]
}

export function removeCellRef(list: CellRef[], id: string): CellRef[] {
  return list.filter((r) => r.id !== id)
}

export function resolveCellRefs(refs: CellRef[], liveEntries: EncyRefSource[] = []): CellRef[] {
  if (!liveEntries.length) return refs
  const map = new Map(liveEntries.map((e) => [e.id, e]))
  return refs.map((r) => {
    const live = map.get(r.id)
    if (!live) return r
    return {
      ...r,
      title: live.title || r.title,
      type: live.type ?? r.type,
      summary: live.summary ?? r.summary,
    }
  })
}
