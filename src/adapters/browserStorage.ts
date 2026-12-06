/**
 * Browser storage facade — delegates to `IndexedDBWorkspaceAdapter` & `AssetStore`.
 * Preserves backward-compatible exports for existing callers and tests.
 */
import {
  isSupportedImageFile,
  isSupportedMediaFile,
  isSupportedVideoFile,
  MAX_IMAGE_FILE_BYTES,
  MAX_VIDEO_FILE_BYTES,
  storeImageFileToAsset,
  storeMediaFileToAsset,
} from '@/adapters/assetStore'
import {
  indexedDbWorkspace,
  isQuotaExceededError,
  StorageQuotaError,
} from '@/adapters/indexedDbWorkspace'
import type { DocumentRevision, ProjectSummary } from '@/adapters/ports/storageAdapter'
import { t, type Lang } from '@/i18n'
import type { StoryboardDocument } from '@/types/storyboard'

export {
  isQuotaExceededError,
  isSupportedImageFile,
  isSupportedMediaFile,
  isSupportedVideoFile,
  MAX_IMAGE_FILE_BYTES,
  MAX_VIDEO_FILE_BYTES,
  StorageQuotaError,
  storeImageFileToAsset,
  storeMediaFileToAsset,
}
export type { DocumentRevision, ProjectSummary }

export async function listProjects(): Promise<ProjectSummary[]> {
  return indexedDbWorkspace.listProjects()
}

export async function loadProjectById(id: string): Promise<StoryboardDocument | null> {
  const loaded = await indexedDbWorkspace.loadProject(id)
  return loaded?.doc ?? null
}

export async function saveProject(doc: StoryboardDocument): Promise<ProjectSummary[]> {
  const res = await indexedDbWorkspace.saveProject(doc)
  return res.projects
}

export async function deleteProjectById(id: string): Promise<ProjectSummary[]> {
  return indexedDbWorkspace.deleteProject(id)
}

export async function loadInitialWorkspace(): Promise<{
  activeDoc: StoryboardDocument | null
  activeRevision: DocumentRevision | null
  projects: ProjectSummary[]
}> {
  return indexedDbWorkspace.loadInitialWorkspace()
}

export async function loadBrowserDocument(): Promise<StoryboardDocument | null> {
  return indexedDbWorkspace.loadLegacyDocument()
}

export async function saveBrowserDocument(doc: StoryboardDocument): Promise<void> {
  await indexedDbWorkspace.saveProject(doc)
}

function readBlobAsDataUrl(file: File, lang: Lang): Promise<string> {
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

export function fileToDataUrl(file: File, lang: Lang = 'en'): Promise<string> {
  if (!isSupportedImageFile(file)) {
    return Promise.reject(new Error(t(lang, 'storage.invalidFileType')))
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return Promise.reject(new Error(t(lang, 'storage.fileTooLarge')))
  }
  return readBlobAsDataUrl(file, lang)
}

export async function mediaFileToDataUrl(
  file: File,
  lang: Lang = 'en',
): Promise<{ url: string; kind: 'image' | 'video' }> {
  if (isSupportedVideoFile(file)) {
    if (file.size > MAX_VIDEO_FILE_BYTES) {
      throw new Error(t(lang, 'storage.fileTooLarge'))
    }
    const url = await readBlobAsDataUrl(file, lang)
    return { url, kind: 'video' }
  }
  const url = await fileToDataUrl(file, lang)
  return { url, kind: 'image' }
}
