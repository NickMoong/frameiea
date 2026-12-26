import type {
  FrameieaFormatId,
  StoryboardAspectRatio,
  StoryboardDocument,
  StoryboardPreset,
} from '@/types/storyboard'

export type StorageBackendKind = 'indexeddb' | 'filesystem' | 'cloud'

export interface ProjectSummary {
  id: string
  /** Shared series/project identifier linking multiple episodes together. */
  projectId?: string
  /** Human-readable Series title (stored in `doc.extras.seriesTitle`). */
  seriesTitle?: string
  /** Optional episode label/number within a series (e.g. `EP.01`). */
  episodeId?: string
  title: string
  preset: StoryboardPreset
  activeFormat?: FrameieaFormatId
  defaultAspectRatio: StoryboardAspectRatio
  cutCount: number
  updatedAt: number
  /** Deterministic content revision hash (Safe LWW conflict detection). */
  rev?: string
}

export interface DocumentRevision {
  /** Deterministic content hash (`rev_<hex>`) of the canonical document JSON. */
  rev: string
  updatedAt: number
  deviceId?: string
}

export interface LoadedWorkspaceDocument {
  doc: StoryboardDocument
  revision: DocumentRevision
  /** Number of referenced images/audio clips whose stored bytes are missing or unreadable. */
  unreadableAssetCount?: number
}

export type SaveDocumentResult =
  | {
      status: 'saved'
      revision: DocumentRevision
      projects: ProjectSummary[]
      /** Referenced images/audio whose bytes could not be read here, so they were not stored. */
      missingAssetCount?: number
      /** Where the previous, unreadable board file was kept before this save replaced it. */
      unreadableCopyPath?: string
    }
  | {
      /**
       * Safe LWW protection: the backing store (another tab, Dropbox/iCloud/Git folder sync, or cloud)
       * was modified after `expectedBaseRev`. Instead of overwriting, a non-destructive conflict copy
       * is saved alongside the latest remote/disk version.
       */
      status: 'conflict_copied'
      conflictDocId: string
      conflictTitle: string
      conflictPath?: string
      latestRemoteDoc: StoryboardDocument
      latestRemoteRevision: DocumentRevision
      projects: ProjectSummary[]
    }

export interface WorkspaceStorageAdapter {
  readonly kind: StorageBackendKind
  /** Human-readable storage target label (e.g. `"Browser"` or bound local folder name). */
  readonly label: string
  listProjects(): Promise<ProjectSummary[]>
  loadProject(id: string): Promise<LoadedWorkspaceDocument | null>
  saveProject(
    doc: StoryboardDocument,
    expectedBaseRev?: string,
  ): Promise<SaveDocumentResult>
  deleteProject(id: string): Promise<ProjectSummary[]>
}
