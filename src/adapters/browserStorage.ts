import { del, get, set } from 'idb-keyval'
import { parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'
import type {
  StoryboardAspectRatio,
  StoryboardDocument,
  StoryboardPreset,
} from '@/types/storyboard'

const LEGACY_DOC_KEY = 'frameiea:active-doc:v1'
const PROJECT_LIST_KEY = 'frameiea:project-list:v1'
const ACTIVE_ID_KEY = 'frameiea:active-id:v1'
const docKey = (id: string) => `frameiea:doc:${id}`

export interface ProjectSummary {
  id: string
  title: string
  preset: StoryboardPreset
  defaultAspectRatio: StoryboardAspectRatio
  cutCount: number
  updatedAt: number
}

function toSummary(doc: StoryboardDocument): ProjectSummary {
  return {
    id: doc.id,
    title: doc.title || 'Untitled',
    preset: doc.preset,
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
  await set(docKey(doc.id), serialized)
  await set(ACTIVE_ID_KEY, doc.id)
  await set(LEGACY_DOC_KEY, serialized)

  const existing = await listProjects()
  const nextSummary = toSummary(doc)
  const merged = [nextSummary, ...existing.filter((p) => p.id !== doc.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt,
  )
  await set(PROJECT_LIST_KEY, merged)
  return merged
}

export async function deleteProjectById(id: string): Promise<ProjectSummary[]> {
  await del(docKey(id))
  const existing = await listProjects()
  const filtered = existing.filter((p) => p.id !== id)
  await set(PROJECT_LIST_KEY, filtered)
  const activeId = await get<string>(ACTIVE_ID_KEY)
  if (activeId === id) {
    if (filtered[0]) {
      await set(ACTIVE_ID_KEY, filtered[0].id)
    } else {
      await del(ACTIVE_ID_KEY)
    }
  }
  return filtered
}

export async function loadInitialWorkspace(): Promise<{
  activeDoc: StoryboardDocument | null
  projects: ProjectSummary[]
}> {
  const projects = await listProjects()
  const activeId = await get<string>(ACTIVE_ID_KEY)

  if (projects.length > 0) {
    const targetId = activeId && projects.some((p) => p.id === activeId) ? activeId : projects[0].id
    const loaded = await loadProjectById(targetId)
    if (loaded) {
      return { activeDoc: loaded, projects }
    }
  }

  // 기존 단일 문서 스토리지(v1) 마이그레이션
  const legacy = await loadBrowserDocument()
  if (legacy) {
    const migratedProjects = await saveProject(legacy)
    return { activeDoc: legacy, projects: migratedProjects }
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

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'))
    reader.readAsDataURL(file)
  })
}
