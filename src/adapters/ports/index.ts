export type {
  AiGenerationProgress,
  AiGenerationResult,
  AiGeneratorContext,
  AiProviderAdapter,
} from '@/adapters/ports/aiGenerator'
export type { AssetPutOptions, AssetStore, StoredAssetHandle } from '@/adapters/ports/assetStore'
export type {
  AuthAdapter,
  AuthProvider,
  AuthSession,
  LocalMigrationSummary,
} from '@/adapters/ports/authAdapter'
export type {
  ShareAdapter,
  SharePrivacyMode,
  SharePublishResult,
  ShareResolveResult,
} from '@/adapters/ports/shareAdapter'
export type {
  DocumentRevision,
  LoadedWorkspaceDocument,
  ProjectSummary,
  SaveDocumentResult,
  StorageBackendKind,
  WorkspaceStorageAdapter,
} from '@/adapters/ports/storageAdapter'
