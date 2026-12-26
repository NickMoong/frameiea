/**
 * Backend-Agnostic Opt-In Cloud Sync, Progressive Auth & Hybrid Privacy Adapter.
 *
 * Implements the Phase 4 contracts from `docs/ROADMAP.md`:
 * - Progressive Auth (`AuthAdapter`): strictly Opt-in (never blocks app entry).
 *   Supports `google`, `github`, `magic_link`, `passkey` against any configured
 *   Open-Core / Firebase / Supabase / Self-Hosted REST endpoint, PLUS a zero-backend
 *   Local E2EE Cloud Sandbox (`local_sandbox`) so creators & contributors can verify
 *   the complete E2EE sync, Safe LWW conflict-copy, offline-queue, and non-destructive
 *   migration workflows immediately with $0 server cost.
 * - Hybrid Privacy (`CloudSyncWorkspaceAdapter`):
 *   - `e2ee_private` (default): encrypts board JSON + every `auf-asset://` Blob client-side
 *     with the user's local 256-bit AES-GCM Vault Key before leaving the browser.
 *   - `collab_review` (explicit opt-in): sends TLS payload so guest reviewers can read &
 *     attach nickname-only pin comments without possessing the owner's private vault key.
 * - Safe LWW + Conflict Copies + Content-Addressed Asset Separation + Offline Queue.
 */
import { get as idbGet, set as idbSet } from 'idb-keyval'
import { assetStore, resolveAssetBytesForPack } from '@/adapters/assetStore'
import {
  CLOUD_OFFLINE_QUEUE_KEY,
  computeDocumentRevision,
  formatConflictTimestamp,
  indexedDbWorkspace,
  toProjectSummary,
} from '@/adapters/indexedDbWorkspace'
import type { AssetStore } from '@/adapters/ports/assetStore'
import type {
  AuthAdapter,
  AuthProvider,
  AuthSession,
  LocalMigrationSummary,
} from '@/adapters/ports/authAdapter'
import type {
  DocumentRevision,
  LoadedWorkspaceDocument,
  ProjectSummary,
  SaveDocumentResult,
  WorkspaceStorageAdapter,
} from '@/adapters/ports/storageAdapter'
import {
  bytesToBase64Url,
  decryptBytesE2ee,
  decryptJsonE2ee,
  encryptBytesE2ee,
  encryptJsonE2ee,
  generateE2eeKey,
  isE2eeEnvelope,
} from '@/core/e2ee'
import { getBoardPrivacyMode, type BoardPrivacyMode } from '@/core/review'
import { makeStoryboardId, parseStoryboardDocument, serializeStoryboardDocument } from '@/core/schema'
import type { StoryboardDocument } from '@/types/storyboard'

export { CLOUD_OFFLINE_QUEUE_KEY }
export const CLOUD_CONFIG_STORAGE_KEY = 'frameiea:cloud-config:v1'
export const CLOUD_SANDBOX_KV_KEY = 'frameiea:cloud-sandbox:v1'

export type CloudTransportMode = 'local_sandbox' | 'remote_http'

export interface CloudEndpointConfig {
  mode: CloudTransportMode
  /** Optional Open-Core / Self-Hosted / Firebase / Supabase Cloud Workspace API base URL. */
  apiBaseUrl: string
  /** Optional E2EE Share Endpoint URL (defaults to `apiBaseUrl` when omitted). */
  shareApiUrl: string
  /** Local-only 256-bit AES-GCM E2EE Vault Key for `e2ee_private` boards (NEVER sent to servers). */
  vaultKeyBase64Url: string
  /** Active Progressive Auth session (null when purely local). */
  session: AuthSession | null
  /** Optional Bearer token for remote_http requests. */
  authToken?: string
}

export type CloudSyncErrorCode = 'offline' | 'no_address' | 'asset_rejected'

/** A cloud failure the app explains in the user's language. */
export class CloudSyncError extends Error {
  readonly code: CloudSyncErrorCode
  readonly httpStatus?: number

  constructor(code: CloudSyncErrorCode, message: string, httpStatus?: number) {
    super(message)
    this.name = 'CloudSyncError'
    this.code = code
    this.httpStatus = httpStatus
  }
}

export interface QueuedCloudEdit {
  docId: string
  doc: StoryboardDocument
  expectedBaseRev?: string
  queuedAt: number
}

export interface CloudSandboxRecord {
  id: string
  summary: ProjectSummary
  revision: DocumentRevision
  privacyMode: BoardPrivacyMode
  /** When `e2ee_private`, base64url of `FAUF_E2EE_V1` encrypted envelope; when `collab_review`, plaintext JSON. */
  payload: string
  encrypted: boolean
}

export interface CloudSandboxState {
  records: Record<string, CloudSandboxRecord>
  /** Deduplicated content-addressed remote blobs keyed by `<sha256>` (encrypted if E2EE). */
  assets: Record<string, { mime: string; encrypted: boolean; dataBase64Url: string }>
}

export interface CloudKvBackend {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
}

const defaultCloudKv: CloudKvBackend = {
  get: <T>(key: string) => idbGet<T>(key),
  set: <T>(key: string, value: T) => idbSet(key, value),
}

function getEnvString(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    return env?.[key]?.trim() ?? ''
  } catch {
    return ''
  }
}

export function getDefaultCloudConfig(): CloudEndpointConfig {
  const envApi = getEnvString('VITE_FRAMEIEA_CLOUD_API')
  const envShare = getEnvString('VITE_FRAMEIEA_SHARE_API') || envApi
  return {
    mode: envApi ? 'remote_http' : 'local_sandbox',
    apiBaseUrl: envApi,
    shareApiUrl: envShare,
    vaultKeyBase64Url: '',
    session: null,
  }
}

export function loadCloudConfig(): CloudEndpointConfig {
  const defaults = getDefaultCloudConfig()
  if (typeof window === 'undefined') return defaults
  try {
    const raw = window.localStorage.getItem(CLOUD_CONFIG_STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<CloudEndpointConfig>
    return {
      mode: parsed.mode === 'remote_http' ? 'remote_http' : 'local_sandbox',
      apiBaseUrl: typeof parsed.apiBaseUrl === 'string' ? parsed.apiBaseUrl : defaults.apiBaseUrl,
      shareApiUrl:
        typeof parsed.shareApiUrl === 'string' ? parsed.shareApiUrl : defaults.shareApiUrl,
      vaultKeyBase64Url:
        typeof parsed.vaultKeyBase64Url === 'string' ? parsed.vaultKeyBase64Url : '',
      session: parsed.session ?? null,
      ...(typeof parsed.authToken === 'string' ? { authToken: parsed.authToken } : {}),
    }
  } catch {
    return defaults
  }
}

export function saveCloudConfig(config: CloudEndpointConfig): CloudEndpointConfig {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CLOUD_CONFIG_STORAGE_KEY, JSON.stringify(config))
    } catch {
      // ignore privacy-mode storage errors
    }
  }
  return config
}

export async function ensureVaultKey(config: CloudEndpointConfig): Promise<CloudEndpointConfig> {
  if (config.vaultKeyBase64Url.trim()) return config
  const { keyBase64Url } = await generateE2eeKey()
  const next = { ...config, vaultKeyBase64Url: keyBase64Url }
  return saveCloudConfig(next)
}

function base64UrlToUint8(b64u: string): Uint8Array {
  const clean = b64u.replace(/-/g, '+').replace(/_/g, '/')
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4)
  const bin = atob(padded)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

function collectReferencedAssetUris(doc: StoryboardDocument): string[] {
  const uris = new Set<string>()
  for (const cut of doc.cuts) {
    for (const cand of cut.visuals.candidates) {
      if (cand.url.startsWith('auf-asset://')) uris.add(cand.url)
    }
  }
  for (const track of doc.audioTracks ?? []) {
    for (const clip of track.clips) {
      if (clip.uri?.startsWith('auf-asset://')) uris.add(clip.uri)
    }
  }
  if (doc.assets) {
    for (const asset of Object.values(doc.assets)) {
      if (asset.uri.startsWith('auf-asset://')) uris.add(asset.uri)
    }
  }
  return [...uris]
}

export class CloudSyncWorkspaceAdapter implements WorkspaceStorageAdapter {
  readonly kind = 'cloud' as const
  readonly label = 'Cloud Sync'

  private config: CloudEndpointConfig
  private readonly kv: CloudKvBackend
  private readonly assets: AssetStore
  private readonly fetchImpl: typeof fetch
  private readonly isOnlineFn: () => boolean

  constructor(opts: {
    config: CloudEndpointConfig
    kv?: CloudKvBackend
    assets?: AssetStore
    fetchImpl?: typeof fetch
    isOnline?: () => boolean
  }) {
    this.config = opts.config
    this.kv = opts.kv ?? defaultCloudKv
    this.assets = opts.assets ?? assetStore
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
    this.isOnlineFn =
      opts.isOnline ??
      (() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true))
  }

  getConfig(): CloudEndpointConfig {
    return this.config
  }

  setConfig(next: CloudEndpointConfig): void {
    this.config = next
  }

  /** Base URL of the chosen server, or null for the local sandbox. Throws if the server has no address. */
  getRemoteBaseUrl(): string | null {
    if (this.config.mode !== 'remote_http') return null
    const base = this.config.apiBaseUrl.trim().replace(/\/+$/, '')
    if (!base) throw new CloudSyncError('no_address', 'No cloud server address is set.')
    return base
  }

  private async readSandbox(): Promise<CloudSandboxState> {
    const raw = await this.kv.get<CloudSandboxState>(CLOUD_SANDBOX_KV_KEY)
    if (raw && typeof raw === 'object' && raw.records && raw.assets) {
      return raw
    }
    return { records: {}, assets: {} }
  }

  private async writeSandbox(state: CloudSandboxState): Promise<void> {
    await this.kv.set(CLOUD_SANDBOX_KV_KEY, state)
  }

  async getOfflineQueue(): Promise<QueuedCloudEdit[]> {
    const raw = await this.kv.get<QueuedCloudEdit[]>(CLOUD_OFFLINE_QUEUE_KEY)
    return Array.isArray(raw) ? raw : []
  }

  private async enqueueOfflineEdit(edit: QueuedCloudEdit): Promise<QueuedCloudEdit[]> {
    const queue = await this.getOfflineQueue()
    const next = [...queue.filter((q) => q.docId !== edit.docId), edit]
    await this.kv.set(CLOUD_OFFLINE_QUEUE_KEY, next)
    return next
  }

  private async dequeue(edit: QueuedCloudEdit): Promise<void> {
    const queue = await this.getOfflineQueue()
    await this.kv.set(
      CLOUD_OFFLINE_QUEUE_KEY,
      queue.filter((q) => q.docId !== edit.docId || q.queuedAt !== edit.queuedAt),
    )
  }

  /** Sends what is waiting. Boards that fail stay queued. */
  async flushOfflineQueue(): Promise<{
    flushed: number
    failed: number
    remaining: number
    conflicts: number
    missingAssets: number
  }> {
    const result = { flushed: 0, failed: 0, conflicts: 0, missingAssets: 0 }
    const queue = await this.getOfflineQueue()
    if (!this.isOnlineFn()) return { ...result, remaining: queue.length }

    for (const { docId } of queue) {
      // Look again: the board may have been synced or queued anew while the others were sent.
      const item = (await this.getOfflineQueue()).find((q) => q.docId === docId)
      if (!item) continue
      try {
        const res = await this.saveProject(item.doc, item.expectedBaseRev)
        result.flushed += 1
        if (res.status === 'conflict_copied') result.conflicts += 1
        else result.missingAssets += res.missingAssetCount ?? 0
      } catch {
        result.failed += 1
      }
    }
    return { ...result, remaining: (await this.getOfflineQueue()).length }
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {}
    if (this.config.authToken) {
      headers.Authorization = `Bearer ${this.config.authToken}`
    }
    if (this.config.session?.uid) {
      headers['X-Frameiea-Uid'] = this.config.session.uid
    }
    return headers
  }

  private async encodeRecordPayload(
    doc: StoryboardDocument,
  ): Promise<{ privacyMode: BoardPrivacyMode; payload: string; encrypted: boolean }> {
    const privacyMode = getBoardPrivacyMode(doc)
    if (privacyMode === 'e2ee_private') {
      if (!this.config.vaultKeyBase64Url) {
        this.config = await ensureVaultKey(this.config)
      }
      const { envelopeBytes } = await encryptJsonE2ee(doc, this.config.vaultKeyBase64Url)
      return {
        privacyMode,
        payload: bytesToBase64Url(envelopeBytes),
        encrypted: true,
      }
    }
    return {
      privacyMode,
      payload: serializeStoryboardDocument(doc, { pretty: false }),
      encrypted: false,
    }
  }

  private async decodeRecordPayload(record: {
    payload: string
    encrypted: boolean
  }): Promise<StoryboardDocument | null> {
    if (record.encrypted) {
      if (!this.config.vaultKeyBase64Url) {
        throw new Error('Missing E2EE Vault Key to decrypt private cloud board.')
      }
      const bytes = base64UrlToUint8(record.payload)
      if (!isE2eeEnvelope(bytes)) {
        throw new Error('Corrupted E2EE cloud record.')
      }
      const rawDoc = await decryptJsonE2ee<StoryboardDocument>(
        bytes,
        this.config.vaultKeyBase64Url,
      )
      const parsed = parseStoryboardDocument(JSON.stringify(rawDoc))
      return parsed.ok ? parsed.doc : rawDoc
    }
    const parsed = parseStoryboardDocument(record.payload)
    return parsed.ok ? parsed.doc : null
  }

  /**
   * Stores the board's images and audio in `target`: the sandbox, or the server at that base URL.
   * Throws when one is refused. Returns how many could not be read in this browser.
   */
  private async uploadReferencedAssets(
    doc: StoryboardDocument,
    encryptAssets: boolean,
    target: CloudSandboxState | string,
  ): Promise<number> {
    let missing = 0
    for (const uri of collectReferencedAssetUris(doc)) {
      const shaKey = uri.replace(/^auf-asset:\/\/assets\//, '').replace(/\.[^.]+$/, '')
      if (typeof target !== 'string' && target.assets[shaKey]) continue

      const resolved = await resolveAssetBytesForPack(uri, this.assets).catch(() => null)
      if (!resolved) {
        missing += 1
        continue
      }

      if (typeof target !== 'string') {
        let bytesToStore = resolved.bytes
        if (encryptAssets) {
          if (!this.config.vaultKeyBase64Url) {
            this.config = await ensureVaultKey(this.config)
          }
          const enc = await encryptBytesE2ee(resolved.bytes, this.config.vaultKeyBase64Url)
          bytesToStore = enc.envelopeBytes
        }
        target.assets[shaKey] = {
          mime: resolved.mime,
          encrypted: encryptAssets,
          dataBase64Url: bytesToBase64Url(bytesToStore),
        }
      } else {
        let bytesToSend = resolved.bytes
        if (encryptAssets) {
          if (!this.config.vaultKeyBase64Url) {
            this.config = await ensureVaultKey(this.config)
          }
          const enc = await encryptBytesE2ee(resolved.bytes, this.config.vaultKeyBase64Url)
          bytesToSend = enc.envelopeBytes
        }
        const copy = new Uint8Array(bytesToSend.byteLength)
        copy.set(bytesToSend)
        const res = await this.fetchImpl(`${target}/assets/${encodeURIComponent(shaKey)}`, {
          method: 'PUT',
          headers: {
            ...this.authHeaders(),
            'Content-Type': encryptAssets ? 'application/octet-stream' : resolved.mime,
            'X-Frameiea-Encrypted': encryptAssets ? '1' : '0',
          },
          body: new Blob([copy], {
            type: encryptAssets ? 'application/octet-stream' : resolved.mime,
          }),
        })
        if (!res.ok) {
          throw new CloudSyncError(
            'asset_rejected',
            `Cloud upload of an image or audio file failed (HTTP ${res.status}).`,
            res.status,
          )
        }
      }
    }
    return missing
  }

  private async restoreReferencedAssetsFromSandbox(
    doc: StoryboardDocument,
    sandbox: CloudSandboxState,
  ): Promise<void> {
    const uris = collectReferencedAssetUris(doc)
    for (const uri of uris) {
      const shaKey = uri.replace(/^auf-asset:\/\/assets\//, '').replace(/\.[^.]+$/, '')
      const alreadyLocal = await this.assets.has(shaKey)
      if (alreadyLocal) continue
      const entry = sandbox.assets[shaKey]
      if (!entry) continue
      const rawBytes = base64UrlToUint8(entry.dataBase64Url)
      const plainBytes = entry.encrypted
        ? await decryptBytesE2ee(rawBytes, this.config.vaultKeyBase64Url)
        : rawBytes
      const copy = new Uint8Array(plainBytes.byteLength)
      copy.set(plainBytes)
      await this.assets.putBlob(new Blob([copy], { type: entry.mime }), { optimizeRaster: false })
    }
  }

  async listProjects(): Promise<ProjectSummary[]> {
    const base = this.getRemoteBaseUrl()
    if (base) {
      const res = await this.fetchImpl(`${base}/projects`, {
        method: 'GET',
        headers: this.authHeaders(),
      })
      if (!res.ok) throw new Error(`Failed to list cloud projects (HTTP ${res.status}).`)
      const data = (await res.json()) as { projects?: ProjectSummary[] }
      return Array.isArray(data.projects) ? data.projects : []
    }
    const sandbox = await this.readSandbox()
    return Object.values(sandbox.records)
      .map((r) => r.summary)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  async loadProject(id: string): Promise<LoadedWorkspaceDocument | null> {
    const base = this.getRemoteBaseUrl()
    if (base) {
      const res = await this.fetchImpl(`${base}/projects/${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: this.authHeaders(),
      })
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`Failed to load cloud project (HTTP ${res.status}).`)
      const record = (await res.json()) as CloudSandboxRecord
      const doc = await this.decodeRecordPayload(record)
      if (!doc) return null
      return { doc, revision: record.revision }
    }

    const sandbox = await this.readSandbox()
    const record = sandbox.records[id]
    if (!record) return null
    const doc = await this.decodeRecordPayload(record)
    if (!doc) return null
    await this.restoreReferencedAssetsFromSandbox(doc, sandbox)
    return { doc, revision: record.revision }
  }

  async saveProject(
    doc: StoryboardDocument,
    expectedBaseRev?: string,
  ): Promise<SaveDocumentResult> {
    const base = this.getRemoteBaseUrl()
    if (!this.isOnlineFn()) {
      await this.enqueueOfflineEdit({
        docId: doc.id,
        doc,
        expectedBaseRev,
        queuedAt: Date.now(),
      })
      throw new CloudSyncError(
        'offline',
        'Offline — edit queued for automatic cloud sync when reconnected.',
      )
    }
    const queued = (await this.getOfflineQueue()).find((q) => q.docId === doc.id)
    const result = await this.writeProject(doc, expectedBaseRev, base)
    // The cloud holds this version now. Sending the queued older one later would undo it.
    if (queued) await this.dequeue(queued)
    return result
  }

  private async writeProject(
    doc: StoryboardDocument,
    expectedBaseRev: string | undefined,
    base: string | null,
  ): Promise<SaveDocumentResult> {
    const serializedForRev = serializeStoryboardDocument(doc, { pretty: false })
    const nextRevision = await computeDocumentRevision(serializedForRev, doc.updatedAt)
    const encoded = await this.encodeRecordPayload(doc)

    if (base) {
      const missing = await this.uploadReferencedAssets(doc, encoded.encrypted, base)
      const summary = toProjectSummary(doc, nextRevision.rev)
      const res = await this.fetchImpl(`${base}/projects/${encodeURIComponent(doc.id)}`, {
        method: 'PUT',
        headers: {
          ...this.authHeaders(),
          'Content-Type': 'application/json',
          ...(expectedBaseRev ? { 'If-Match': expectedBaseRev } : {}),
        },
        body: JSON.stringify({
          id: doc.id,
          summary,
          revision: nextRevision,
          privacyMode: encoded.privacyMode,
          encrypted: encoded.encrypted,
          payload: encoded.payload,
        }),
      })

      if (res.status === 409) {
        const conflictData = (await res.json()) as { latestRecord: CloudSandboxRecord }
        const latestRemoteDoc = (await this.decodeRecordPayload(conflictData.latestRecord)) ?? doc
        const conflictDocId = makeStoryboardId('sb')
        const conflictTitle = `[Conflict ${formatConflictTimestamp()}] ${doc.title || 'Untitled'}`
        const conflictDoc: StoryboardDocument = {
          ...doc,
          id: conflictDocId,
          title: conflictTitle,
          updatedAt: Date.now(),
        }
        await this.saveProject(conflictDoc)
        const projects = await this.listProjects()
        return {
          status: 'conflict_copied',
          conflictDocId,
          conflictTitle,
          latestRemoteDoc,
          latestRemoteRevision: conflictData.latestRecord.revision,
          projects,
        }
      }

      if (!res.ok) {
        throw new Error(`Cloud sync failed (HTTP ${res.status}).`)
      }
      const projects = await this.listProjects()
      return {
        status: 'saved',
        revision: nextRevision,
        projects,
        ...(missing > 0 ? { missingAssetCount: missing } : {}),
      }
    }

    // Local E2EE Cloud Sandbox transport
    const sandbox = await this.readSandbox()
    const existing = sandbox.records[doc.id]

    if (expectedBaseRev && existing && existing.revision.rev !== expectedBaseRev) {
      const latestRemoteDoc = (await this.decodeRecordPayload(existing)) ?? doc
      const conflictDocId = makeStoryboardId('sb')
      const conflictTitle = `[Conflict ${formatConflictTimestamp()}] ${doc.title || 'Untitled'}`
      const conflictDoc: StoryboardDocument = {
        ...doc,
        id: conflictDocId,
        title: conflictTitle,
        updatedAt: Date.now(),
      }
      const conflictEncoded = await this.encodeRecordPayload(conflictDoc)
      const conflictRev = await computeDocumentRevision(
        serializeStoryboardDocument(conflictDoc, { pretty: false }),
        conflictDoc.updatedAt,
      )
      await this.uploadReferencedAssets(conflictDoc, conflictEncoded.encrypted, sandbox)
      sandbox.records[conflictDocId] = {
        id: conflictDocId,
        summary: toProjectSummary(conflictDoc, conflictRev.rev),
        revision: conflictRev,
        privacyMode: conflictEncoded.privacyMode,
        encrypted: conflictEncoded.encrypted,
        payload: conflictEncoded.payload,
      }
      await this.writeSandbox(sandbox)
      const projects = Object.values(sandbox.records)
        .map((r) => r.summary)
        .sort((a, b) => b.updatedAt - a.updatedAt)
      return {
        status: 'conflict_copied',
        conflictDocId,
        conflictTitle,
        latestRemoteDoc,
        latestRemoteRevision: existing.revision,
        projects,
      }
    }

    const missing = await this.uploadReferencedAssets(doc, encoded.encrypted, sandbox)
    sandbox.records[doc.id] = {
      id: doc.id,
      summary: toProjectSummary(doc, nextRevision.rev),
      revision: nextRevision,
      privacyMode: encoded.privacyMode,
      encrypted: encoded.encrypted,
      payload: encoded.payload,
    }
    await this.writeSandbox(sandbox)
    const projects = Object.values(sandbox.records)
      .map((r) => r.summary)
      .sort((a, b) => b.updatedAt - a.updatedAt)
    return {
      status: 'saved',
      revision: nextRevision,
      projects,
      ...(missing > 0 ? { missingAssetCount: missing } : {}),
    }
  }

  async deleteProject(id: string): Promise<ProjectSummary[]> {
    const base = this.getRemoteBaseUrl()
    if (base) {
      await this.fetchImpl(`${base}/projects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.authHeaders(),
      })
      return this.listProjects()
    }
    const sandbox = await this.readSandbox()
    delete sandbox.records[id]
    await this.writeSandbox(sandbox)
    return Object.values(sandbox.records)
      .map((r) => r.summary)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }
}

/**
 * Opt-in Progressive Auth Adapter implementing `AuthAdapter`.
 * Never blocks app entry — activated only when the user opts into Cloud Sync.
 */
export class ProgressiveAuthAdapter implements AuthAdapter {
  private readonly getCloudSync: () => CloudSyncWorkspaceAdapter
  private readonly localWorkspace: WorkspaceStorageAdapter
  private readonly fetchImpl: typeof fetch
  private readonly listeners = new Set<(session: AuthSession | null) => void>()

  constructor(opts: {
    getCloudSync: () => CloudSyncWorkspaceAdapter
    localWorkspace?: WorkspaceStorageAdapter
    fetchImpl?: typeof fetch
  }) {
    this.getCloudSync = opts.getCloudSync
    this.localWorkspace = opts.localWorkspace ?? indexedDbWorkspace
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
  }

  private emitSession(session: AuthSession | null): void {
    for (const listener of this.listeners) {
      listener(session)
    }
  }

  async getSession(): Promise<AuthSession | null> {
    return this.getCloudSync().getConfig().session
  }

  onSessionChange(listener: (session: AuthSession | null) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  async signIn(
    provider: AuthProvider,
    opts?: { email?: string; displayName?: string; authToken?: string },
  ): Promise<AuthSession> {
    const adapter = this.getCloudSync()
    let config = await ensureVaultKey(adapter.getConfig())

    let session: AuthSession
    let authToken = opts?.authToken ?? config.authToken

    if (config.mode === 'remote_http' && config.apiBaseUrl) {
      const base = config.apiBaseUrl.replace(/\/+$/, '')
      const res = await this.fetchImpl(`${base}/auth/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          provider,
          ...(opts?.email ? { email: opts.email } : {}),
          ...(opts?.displayName ? { displayName: opts.displayName } : {}),
        }),
      })
      if (!res.ok) {
        throw new Error(`Cloud sign-in failed (HTTP ${res.status}).`)
      }
      const data = (await res.json()) as { session: AuthSession; token?: string }
      session = data.session
      if (data.token) authToken = data.token
    } else {
      // Local E2EE Cloud Sandbox sign-in (zero server required)
      const labelByProvider: Record<AuthProvider, string> = {
        google: 'Google Creator',
        github: 'GitHub Creator',
        magic_link: opts?.email?.trim() || 'creator@local.sandbox',
        passkey: 'Passkey Creator',
      }
      session = {
        uid: `usr_${provider}_${Date.now().toString(36)}`,
        provider,
        email: opts?.email?.trim() || `${provider}@frameiea.local`,
        displayName: opts?.displayName?.trim() || labelByProvider[provider],
      }
    }

    config = saveCloudConfig({
      ...config,
      session,
      ...(authToken ? { authToken } : {}),
    })
    adapter.setConfig(config)
    this.emitSession(session)
    return session
  }

  async signOut(): Promise<void> {
    const adapter = this.getCloudSync()
    const next = saveCloudConfig({
      ...adapter.getConfig(),
      session: null,
      authToken: undefined,
    })
    adapter.setConfig(next)
    this.emitSession(null)
  }

  /**
   * Non-destructive 1-click migration of local IndexedDB projects into Cloud Sync.
   * Always keeps every local IndexedDB project untouched.
   */
  async migrateLocalProjects(projectIds: string[]): Promise<LocalMigrationSummary> {
    const adapter = this.getCloudSync()
    adapter.getRemoteBaseUrl() // Without an address every single board would fail.
    const ids =
      projectIds.length > 0
        ? projectIds
        : (await this.localWorkspace.listProjects()).map((p) => p.id)

    const summary = { migrated: 0, skipped: 0, failed: 0, queued: 0, missingAssets: 0 }
    for (const id of ids) {
      try {
        const loaded = await this.localWorkspace.loadProject(id)
        if (!loaded) {
          summary.skipped += 1
          continue
        }
        const res = await adapter.saveProject(loaded.doc)
        summary.migrated += 1
        if (res.status === 'saved') summary.missingAssets += res.missingAssetCount ?? 0
      } catch (err) {
        if (err instanceof CloudSyncError && err.code === 'offline') summary.queued += 1
        else summary.failed += 1
      }
    }
    return summary
  }
}

export const defaultCloudSyncAdapter = new CloudSyncWorkspaceAdapter({
  config: loadCloudConfig(),
})

export const progressiveAuthAdapter = new ProgressiveAuthAdapter({
  getCloudSync: () => defaultCloudSyncAdapter,
})
