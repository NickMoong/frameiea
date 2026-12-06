import { get, set } from 'idb-keyval'
import { parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'
import type { StoryboardDocument } from '@/types/storyboard'

const DOC_STORAGE_KEY = 'frameiea:active-doc:v1'

export async function loadBrowserDocument(): Promise<StoryboardDocument | null> {
  try {
    const raw = await get<string>(DOC_STORAGE_KEY)
    if (!raw) return null
    const parsed = parseStoryboardDocument(raw)
    return parsed.ok ? parsed.doc : null
  } catch {
    return null
  }
}

export async function saveBrowserDocument(doc: StoryboardDocument): Promise<void> {
  await set(DOC_STORAGE_KEY, serializeStoryboardDocument(doc))
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'))
    reader.readAsDataURL(file)
  })
}
