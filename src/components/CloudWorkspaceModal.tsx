import { useEffect, useState } from 'react'
import {
  Cloud,
  CloudUpload,
  Copy,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import type { AuthProvider } from '@/adapters/ports/authAdapter'
import { Dialog } from '@/components/Dialog'
import { getBoardPrivacyMode } from '@/core/review'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface CloudWorkspaceModalProps {
  open: boolean
  onClose: () => void
}

export function CloudWorkspaceModal({ open, onClose }: CloudWorkspaceModalProps) {
  const {
    doc,
    projects,
    cloudConfig,
    cloudSyncStatus,
    cloudProjects,
    pendingCloudOps,
    updateCloudConfig,
    regenerateVaultKey,
    signInCloud,
    signOutCloud,
    setBoardPrivacyMode,
    syncActiveBoardToCloud,
    migrateLocalProjectsToCloud,
    flushCloudQueue,
    refreshCloudProjects,
    showToast,
    askConfirm,
  } = useFrameieaStore()
  const { t } = useT()

  const [magicEmail, setMagicEmail] = useState('')
  const [revealKey, setRevealKey] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    void refreshCloudProjects()
  }, [open, refreshCloudProjects])

  if (!open) return null

  const privacyMode = getBoardPrivacyMode(doc)
  const session = cloudConfig.session

  const handleSignIn = async (provider: AuthProvider) => {
    setBusy(true)
    try {
      await signInCloud(provider, { email: magicEmail.trim() || undefined })
      showToast(t('cloud.signedInToast'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('cloud.authError'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleRotateKey = async () => {
    // Files locked with the current key can only be opened with that key.
    const accepted =
      !cloudConfig.vaultKeyBase64Url ||
      (await askConfirm({
        title: t('confirm.rotateKeyTitle'),
        body: t('confirm.rotateKeyBody'),
        confirmLabel: t('cloud.rotateKeyBtn'),
      }))
    if (!accepted) return
    await regenerateVaultKey()
    showToast(t('cloud.vaultKeyRotated'))
  }

  const handleMigrateAll = async () => {
    setBusy(true)
    try {
      const res = await migrateLocalProjectsToCloud()
      const failed = res.failed + res.skipped
      if (failed > 0) {
        const total = failed + res.migrated + res.queued
        showToast(t('cloud.migrateFailedToast', { failed, total }), 'error')
      } else if (res.missingAssets > 0) {
        showToast(t('cloud.assetsMissing', { count: res.missingAssets }), 'error')
      } else if (res.queued > 0) {
        showToast(t('cloud.migrateQueuedToast', { count: res.queued }))
      } else {
        showToast(t('cloud.migratedToast', { count: res.migrated }))
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('cloud.syncError'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleSyncNow = async () => {
    setBusy(true)
    try {
      const status = await syncActiveBoardToCloud()
      if (status === 'saved') showToast(t('cloud.syncedToast'))
      else if (status === 'conflict_copied') showToast(t('cloud.conflictToast'), 'error')
      else if (status === 'queued') showToast(t('cloud.queuedToast'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      label={t('cloud.modalTitle')}
      onClose={onClose}
      testId="cloud-workspace-modal"
      className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 font-semibold">
          <Cloud className="h-4 w-4 shrink-0 text-indigo-500" />
          <span className="truncate">{t('cloud.modalTitle')}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('script.cancel')}
          className="tap rounded-lg p-1 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Open-Core Zero-Login-Wall Notice */}
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/25 dark:text-emerald-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <div>
          <p className="font-semibold">{t('cloud.optInTitle')}</p>
          <p className="mt-0.5 text-emerald-800/80 dark:text-emerald-300/80">
            {t('cloud.optInDesc')}
          </p>
        </div>
      </div>

      {/* Backend-Agnostic Transport Selector */}
      <div className="mb-4 space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
            {t('cloud.backendTitle')}
          </span>
          <div className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px] dark:border-zinc-700 dark:bg-zinc-900">
            <button
              type="button"
              data-testid="cloud-mode-sandbox"
              onClick={() => updateCloudConfig({ mode: 'local_sandbox' })}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                cloudConfig.mode === 'local_sandbox'
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              {t('cloud.modeSandbox')}
            </button>
            <button
              type="button"
              data-testid="cloud-mode-remote"
              onClick={() => updateCloudConfig({ mode: 'remote_http' })}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                cloudConfig.mode === 'remote_http'
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              {t('cloud.modeRemote')}
            </button>
          </div>
        </div>

        {cloudConfig.mode === 'remote_http' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('cloud.apiUrlLabel')}
              </label>
              <input
                aria-label={t('cloud.apiUrlLabel')}
                data-testid="cloud-api-url-input"
                value={cloudConfig.apiBaseUrl}
                onChange={(e) =>
                  updateCloudConfig({
                    apiBaseUrl: e.target.value,
                    shareApiUrl: cloudConfig.shareApiUrl || e.target.value,
                  })
                }
                placeholder="https://cloud.example.com/api"
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('cloud.shareUrlLabel')}
              </label>
              <input
                aria-label={t('cloud.shareUrlLabel')}
                data-testid="cloud-share-url-input"
                value={cloudConfig.shareApiUrl}
                onChange={(e) => updateCloudConfig({ shareApiUrl: e.target.value })}
                placeholder="https://share.example.com"
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
          </div>
        )}
      </div>

      {/* Progressive Auth Section */}
      <div className="mb-4 space-y-3 rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
        {cloudConfig.mode === 'local_sandbox' && (
          <p
            data-testid="cloud-sandbox-notice"
            className="rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {t('cloud.sandboxNotice')}
          </p>
        )}
        {session ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {session.displayName || session.email}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {session.provider.toUpperCase()} · {session.email}
                </p>
              </div>
              <button
                type="button"
                data-testid="auth-signout-btn"
                onClick={() => void signOutCloud()}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('cloud.signOutBtn')}</span>
              </button>
            </div>

            {/* 1-Click Non-Destructive Local Migration */}
            <div className="flex flex-col items-start justify-between gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/40 p-2.5 dark:border-indigo-900/50 dark:bg-indigo-950/20 sm:flex-row sm:items-center">
              <div className="text-[11px]">
                <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                  {t('cloud.migrateTitle', { count: projects.length })}
                </p>
                <p className="text-indigo-800/80 dark:text-indigo-300/80">
                  {t('cloud.migrateDesc')}
                </p>
              </div>
              <button
                type="button"
                data-testid="cloud-migrate-local-btn"
                disabled={busy}
                onClick={() => void handleMigrateAll()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                <span>{t('cloud.migrateBtn')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
              <LogIn className="h-3.5 w-3.5 text-indigo-500" />
              <span>{t('cloud.signInTitle')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                data-testid="auth-signin-google"
                disabled={busy}
                onClick={() => void handleSignIn('google')}
                className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-zinc-700 dark:hover:bg-indigo-950/30"
              >
                Google
              </button>
              <button
                type="button"
                data-testid="auth-signin-github"
                disabled={busy}
                onClick={() => void handleSignIn('github')}
                className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-zinc-700 dark:hover:bg-indigo-950/30"
              >
                GitHub
              </button>
              <button
                type="button"
                data-testid="auth-signin-passkey"
                disabled={busy}
                onClick={() => void handleSignIn('passkey')}
                className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-zinc-700 dark:hover:bg-indigo-950/30"
              >
                Passkey
              </button>
              <button
                type="button"
                data-testid="auth-signin-magic"
                disabled={busy}
                onClick={() => void handleSignIn('magic_link')}
                className="rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-semibold hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-zinc-700 dark:hover:bg-indigo-950/30"
              >
                Magic Link
              </button>
            </div>
            <input
              type="email"
              value={magicEmail}
              onChange={(e) => setMagicEmail(e.target.value)}
              placeholder={t('cloud.magicEmailPlaceholder')}
              aria-label={t('cloud.magicEmailPlaceholder')}
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
            />
          </div>
        )}
      </div>

      {/* Hybrid Privacy Model: Private E2EE vs Collab Review */}
      <div className="mb-4 space-y-2.5 rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
            {t('cloud.privacySectionTitle')}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            data-testid="privacy-mode-e2ee"
            onClick={() => setBoardPrivacyMode('e2ee_private')}
            className={`flex items-start gap-2 rounded-xl border p-3 text-left transition ${
              privacyMode === 'e2ee_private'
                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800'
            }`}
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <div>
              <p className="text-xs font-semibold">{t('cloud.modeE2eeTitle')}</p>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{t('cloud.modeE2eeDesc')}</p>
            </div>
          </button>
          <button
            type="button"
            data-testid="privacy-mode-collab"
            onClick={() => setBoardPrivacyMode('collab_review')}
            className={`flex items-start gap-2 rounded-xl border p-3 text-left transition ${
              privacyMode === 'collab_review'
                ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30'
                : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800'
            }`}
          >
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <div>
              <p className="text-xs font-semibold">{t('cloud.modeCollabTitle')}</p>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{t('cloud.modeCollabDesc')}</p>
            </div>
          </button>
        </div>

        {/* Local E2EE Vault Key Controls */}
        {privacyMode === 'e2ee_private' && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/50">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <span className="font-medium text-zinc-600 dark:text-zinc-300">
              {t('cloud.vaultKeyLabel')}:
            </span>
            <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-700 dark:text-zinc-200">
              {cloudConfig.vaultKeyBase64Url
                ? revealKey
                  ? cloudConfig.vaultKeyBase64Url
                  : `${cloudConfig.vaultKeyBase64Url.slice(0, 8)}••••••••••••••••`
                : t('cloud.vaultKeyPending')}
            </code>
            {cloudConfig.vaultKeyBase64Url && (
              <>
                <button
                  type="button"
                  onClick={() => setRevealKey((v) => !v)}
                  className="rounded border border-zinc-200 px-1.5 py-0.5 text-[11px] hover:bg-white dark:border-zinc-700"
                >
                  {revealKey ? t('export.hidePreview') : t('export.showPreview')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(cloudConfig.vaultKeyBase64Url)
                      .then(() => showToast(t('cloud.vaultKeyCopied')))
                      .catch(() => showToast(t('clipboard.copyFailed'), 'error'))
                  }}
                  className="rounded border border-zinc-200 p-1 hover:bg-white dark:border-zinc-700"
                  title={t('inspector.copy')}
                  aria-label={t('inspector.copy')}
                >
                  <Copy className="h-3 w-3" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void handleRotateKey()}
              className="rounded border border-zinc-200 px-1.5 py-0.5 text-[11px] hover:bg-white dark:border-zinc-700"
            >
              {t('cloud.rotateKeyBtn')}
            </button>
          </div>
        )}
      </div>

      {/* Sync Controls & Synced Cloud Boards */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>
            {t('cloud.syncedBoardsCount', { count: cloudProjects.length })}
          </span>
          {pendingCloudOps > 0 && (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              {t('cloud.offlineQueueBadge', { count: pendingCloudOps })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {pendingCloudOps > 0 && (
            <button
              type="button"
              onClick={() => void flushCloudQueue()}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('cloud.flushQueueBtn')}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="cloud-sync-now-btn"
            disabled={busy || !session}
            onClick={() => void handleSyncNow()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${cloudSyncStatus === 'syncing' ? 'animate-spin' : ''}`}
            />
            <span>{t('cloud.syncNowBtn')}</span>
          </button>
        </div>
      </div>
    </Dialog>
  )
}
