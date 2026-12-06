/**
 * Canonical $N + M$ Adapter Plugin Interface for AUF Middleware.
 *
 * Inspired by OpenTimelineIO adapters, Pandoc AST readers/writers, and glTF strict diagnostics:
 * every external format adapter explicitly reports lossless, approximated, and dropped fields
 * instead of silently discarding data.
 */
import type { FrameieaFormatId, StoryboardDocument } from '@/types/storyboard'

export type AdapterLossSeverity = 'info' | 'warn'

export interface AdapterDiagnostic {
  code: string
  severity: AdapterLossSeverity
  message: string
  cutId?: string
  cutIndex?: number
}

export interface AdapterLossReport {
  adapterId: string
  targetLabel: string
  direction: 'import' | 'export' | 'conform'
  losslessFields: string[]
  approximatedFields: string[]
  droppedFields: string[]
  diagnostics: AdapterDiagnostic[]
}

export interface AdapterExportResult<TOutput> {
  ok: true
  output: TOutput
  mimeType: string
  suggestedExtension: string
  report: AdapterLossReport
}

export type AdapterImportResult =
  | {
      ok: true
      doc: StoryboardDocument
      report: AdapterLossReport
    }
  | {
      ok: false
      reason: string
    }

export interface AdapterConformChange {
  cutId: string
  cutIndexBefore: number
  cutIndexAfter: number
  previousDurationMs?: number
  nextDurationMs: number
  durationDeltaMs: number
  reordered: boolean
}

export type AdapterConformResult =
  | {
      ok: true
      doc: StoryboardDocument
      matchedCuts: number
      unmatchedClips: number
      preservedUnmatchedCuts: number
      changes: AdapterConformChange[]
      report: AdapterLossReport
    }
  | {
      ok: false
      reason: string
    }

export interface AdapterFormatDescriptor {
  id: string
  name: string
  extensions: string[]
  supportsImport: boolean
  supportsExport: boolean
  supportsConform: boolean
  compatibleApps: string[]
}

export interface AdapterExportContext {
  formatId?: FrameieaFormatId
}
