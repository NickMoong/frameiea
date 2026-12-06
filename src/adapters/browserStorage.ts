import { del, get, set } from 'idb-keyval'
import { parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'
import { t, type Lang } from '@/i18n'
import type {
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardDocument,
  StoryboardPreset,
} from '@/types/storyboard'

const LEGACY_DOC_KEY = 'frameiea:active-doc:v1'
const PROJECT_LIST_KEY = 'frameiea:project-list:v1'
const ACTIVE_ID_KEY = 'frameiea:active-id:v1'
const docKey = (id: string) => `frameiea:doc:${id}`

export const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024
const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i

export interface ProjectSummary {
  id: string
  title: string
  preset: StoryboardPreset
  activeFormat?: FrameieaFormatId
  defaultAspectRatio: StoryboardAspectRatio
  cutCount: number
  updatedAt: number
}

export class StorageQuotaError extends Error {
  constructor(message = 'Browser storage quota exceeded') {
    super(message)
    this.name = 'StorageQuotaError'
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (err instanceof StorageQuotaError) return true
  if (typeof DOMException !== 'undefined' && err instanceof DOMException) {
    if (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014
    ) {
      return true
    }
  }
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name: unknown }).name)
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return true
  }
  if (err instanceof Error && /quota/i.test(err.message)) return true
  return false
}

function toSummary(doc: StoryboardDocument): ProjectSummary {
  return {
    id: doc.id,
    title: doc.title || 'Untitled',
    preset: doc.preset,
    ...(doc.activeFormat ? { activeFormat: doc.activeFormat } : {}),
    defaultAspectRatio: doc.defaultAspectRatio,
    cutCount: doc.cuts.length,
    updatedAt: doc.updatedAt,
  }
}

export async function listProjects(): Promise<ProjectSummary[]> {
  try {
    const list = await get<ProjectSummary[]>(PROJECT_LIST_KEY)
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export async function loadProjectById(id: string): Promise<StoryboardDocument | null> {
  try {
    const raw = await get<string>(docKey(id))
    if (!raw) return null
    const parsed = parseStoryboardDocument(raw)
    return parsed.ok ? parsed.doc : null
  } catch {
    return null
  }
}

export async function saveProject(doc: StoryboardDocument): Promise<ProjectSummary[]> {
  const serialized = serializeStoryboardDocument(doc)
  const existing = await listProjects()
  const nextSummary = toSummary(doc)
  const merged = [nextSummary, ...existing.filter((p) => p.id !== doc.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt,
  )

  try {
    await set(docKey(doc.id), serialized)
    await set(ACTIVE_ID_KEY, doc.id)
    await set(PROJECT_LIST_KEY, merged)
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new StorageQuotaError(err instanceof Error ? err.message : undefined)
    }
    throw err
  }

  // Legacy key mirror is best-effort so duplicate storage does not break primary saves under tight quota.
  try {
    await set(LEGACY_DOC_KEY, serialized)
  } catch {
    // ignore quota or legacy mirror write failure
  }

  return merged
}

export async function deleteProjectById(id: string): Promise<ProjectSummary[]> {
  try {
    await del(docKey(id))
  } catch {
    // ignore deletion failure for missing/corrupt entry
  }

  const existing = await listProjects()
  const filtered = existing.filter((p) => p.id !== id)

  try {
    await set(PROJECT_LIST_KEY, filtered)
    const activeId = await get<string>(ACTIVE_ID_KEY)
    if (activeId === id) {
      if (filtered[0]) {
        await set(ACTIVE_ID_KEY, filtered[0].id)
      } else {
        await del(ACTIVE_ID_KEY)
      }
    }
  } catch {
    // ignore storage errors on cleanup
  }

  return filtered
}

export async function loadInitialWorkspace(): Promise<{
  activeDoc: StoryboardDocument | null
  projects: ProjectSummary[]
}> {
  const projects = await listProjects()
  let activeId: string | undefined
  try {
    activeId = await get<string>(ACTIVE_ID_KEY)
  } catch {
    activeId = undefined
  }

  if (projects.length > 0) {
    const targetId = activeId && projects.some((p) => p.id === activeId) ? activeId : projects[0].id
    const loaded = await loadProjectById(targetId)
    if (loaded) {
      return { activeDoc: loaded, projects }
    }
  }

  // Migrate legacy single-document storage (v1).
  const legacy = await loadBrowserDocument()
  if (legacy) {
    try {
      const migratedProjects = await saveProject(legacy)
      return { activeDoc: legacy, projects: migratedProjects }
    } catch {
      return { activeDoc: legacy, projects }
    }
  }

  return { activeDoc: null, projects: [] }
}

export async function loadBrowserDocument(): Promise<StoryboardDocument | null> {
  try {
    const raw = await get<string>(LEGACY_DOC_KEY)
    if (!raw) return null
    const parsed = parseStoryboardDocument(raw)
    return parsed.ok ? parsed.doc : null
  } catch {
    return null
  }
}

export async function saveBrowserDocument(doc: StoryboardDocument): Promise<void> {
  await saveProject(doc)
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type) {
    return file.type.startsWith('image/')
  }
  return IMAGE_EXT_REGEX.test(file.name)
}

export function fileToDataUrl(file: File, lang: Lang = 'en'): Promise<string> {
  if (!isSupportedImageFile(file)) {
    return Promise.reject(new Error(t(lang, 'storage.invalidFileType')))
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return Promise.reject(new Error(t(lang, 'storage.fileTooLarge')))
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const res = reader.result
      if (typeof res === 'string' && res.startsWith('data:')) {
        resolve(res)
      } else {
        reject(new Error(t(lang, 'storage.fileReadError')))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error(t(lang, 'storage.fileReadError')))
    reader.onabort = () => reject(new Error(t(lang, 'storage.fileReadError')))
    reader.readAsDataURL(file)
  })
}
