import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Download,
  Globe,
  Layers,
  PackagePlus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { triggerDownload } from '@/adapters/browserExport'
import {
  BUILT_IN_COMMUNITY_CATALOG,
  createTemplatePackFromDocument,
  type CommunityPack,
  type CommunityStampDefinition,
} from '@/core/communityHub'
import { renderSketchStroke } from '@/core/sketchSvg'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface CommunityHubModalProps {
  open: boolean
  onClose: () => void
  initialTab?: 'stamps' | 'templates' | 'import'
}

function StampSvgPreview({ stamp }: { stamp: CommunityStampDefinition }) {
  return (
    <svg
      viewBox={stamp.viewBox}
      className="h-12 w-12 shrink-0 rounded-lg border border-zinc-200 bg-white p-1 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
      aria-hidden="true"
    >
      {stamp.strokes.map((st) => {
        const rendered = renderSketchStroke(st)
        if (!rendered?.d) return null
        return rendered.isFilledPolygon ? (
          <path key={st.id} d={rendered.d} fill="currentColor" />
        ) : (
          <path
            key={st.id}
            d={rendered.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={Math.max(10, rendered.strokeWidth * 1.4)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      })}
    </svg>
  )
}

export function CommunityHubModal({
  open,
  onClose,
  initialTab = 'stamps',
}: CommunityHubModalProps) {
  const {
    doc,
    lang,
    installedCommunityPacks,
    installCommunityPack,
    uninstallCommunityPack,
    installCommunityPackFromUrl,
    installCommunityPackFromJson,
    loadCommunityTemplate,
    showToast,
  } = useFrameieaStore()
  const { t } = useT()
  const isKo = lang === 'ko'

  const [tab, setTab] = useState<'stamps' | 'templates' | 'import'>(initialTab)
  const [packUrl, setPackUrl] = useState('')
  const [packJson, setPackJson] = useState('')
  const [installingUrl, setInstallingUrl] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setErrorMsg(null)
    }
  }, [initialTab, open])

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open])

  const installedIds = useMemo(
    () => new Set(installedCommunityPacks.map((p) => p.id)),
    [installedCommunityPacks],
  )

  // Combine curated catalog + custom installed packs without duplicates
  const allStampPacks = useMemo(() => {
    const builtIn = BUILT_IN_COMMUNITY_CATALOG.filter((p) => p.kind === 'stamp_pack')
    const builtInIds = new Set(builtIn.map((p) => p.id))
    const custom = installedCommunityPacks.filter(
      (p) => p.kind === 'stamp_pack' && !builtInIds.has(p.id),
    )
    return [...custom, ...builtIn]
  }, [installedCommunityPacks])

  const allTemplatePacks = useMemo(() => {
    const builtIn = BUILT_IN_COMMUNITY_CATALOG.filter((p) => p.kind === 'template_pack')
    const builtInIds = new Set(builtIn.map((p) => p.id))
    const custom = installedCommunityPacks.filter(
      (p) => p.kind === 'template_pack' && !builtInIds.has(p.id),
    )
    return [...custom, ...builtIn]
  }, [installedCommunityPacks])

  if (!open) return null

  const handleToggleInstall = async (pack: CommunityPack) => {
    if (installedIds.has(pack.id)) {
      await uninstallCommunityPack(pack.id)
      showToast(t('hub.uninstalledToast', { title: isKo && pack.titleKo ? pack.titleKo : pack.title }))
    } else {
      await installCommunityPack(pack)
      showToast(t('hub.installedToast', { title: isKo && pack.titleKo ? pack.titleKo : pack.title }))
    }
  }

  const handleInstallUrl = async () => {
    if (!packUrl.trim()) return
    setErrorMsg(null)
    setInstallingUrl(true)
    try {
      const pack = await installCommunityPackFromUrl(packUrl.trim())
      setPackUrl('')
      showToast(t('hub.installedToast', { title: pack.title }))
      setTab(pack.kind === 'stamp_pack' ? 'stamps' : 'templates')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('hub.installError'))
    } finally {
      setInstallingUrl(false)
    }
  }

  const handleInstallJson = async () => {
    if (!packJson.trim()) return
    setErrorMsg(null)
    try {
      const pack = await installCommunityPackFromJson(packJson)
      setPackJson('')
      showToast(t('hub.installedToast', { title: pack.title }))
      setTab(pack.kind === 'stamp_pack' ? 'stamps' : 'templates')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('hub.installError'))
    }
  }

  const handleUploadPackFile = async (file?: File) => {
    if (!file) return
    setErrorMsg(null)
    try {
      const text = await file.text()
      const pack = await installCommunityPackFromJson(text)
      showToast(t('hub.installedToast', { title: pack.title }))
      setTab(pack.kind === 'stamp_pack' ? 'stamps' : 'templates')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('hub.installError'))
    }
  }

  const handleExportCurrentAsPack = () => {
    const pack = createTemplatePackFromDocument(doc)
    const slug = (doc.title || 'storyboard')
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: 'application/json;charset=utf-8',
    })
    triggerDownload(blob, `${slug || 'frameiea'}.frameiea-pack.json`)
    showToast(t('hub.exportedPackToast'))
  }

  return (
    <div
      onClick={onClose}
      data-testid="community-hub-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 font-semibold">
            <PackagePlus className="h-4 w-4 shrink-0 text-indigo-500" />
            <span className="truncate">{t('hub.title')}</span>
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              {t('hub.installedCount', { count: installedCommunityPacks.length })}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('script.cancel')}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mb-4 flex flex-wrap gap-1.5 border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <button
            type="button"
            data-testid="hub-tab-stamps"
            onClick={() => setTab('stamps')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'stamps'
                ? 'bg-indigo-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t('hub.tabStamps')}</span>
          </button>
          <button
            type="button"
            data-testid="hub-tab-templates"
            onClick={() => setTab('templates')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'templates'
                ? 'bg-indigo-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('hub.tabTemplates')}</span>
          </button>
          <button
            type="button"
            data-testid="hub-tab-import"
            onClick={() => setTab('import')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === 'import'
                ? 'bg-indigo-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{t('hub.tabImport')}</span>
          </button>
        </div>

        {/* Tab 1: Stamp Packs */}
        {tab === 'stamps' && (
          <div className="space-y-3">
            {allStampPacks.map((pack) => {
              const installed = installedIds.has(pack.id)
              const title = isKo && pack.titleKo ? pack.titleKo : pack.title
              const desc = isKo && pack.descriptionKo ? pack.descriptionKo : pack.description
              return (
                <div
                  key={pack.id}
                  data-pack-id={pack.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {title}
                        </h3>
                        <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          v{pack.version} · {pack.stamps?.length ?? 0} stamps
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{desc}</p>
                      <p className="mt-1 text-[10px] text-zinc-400">by {pack.author}</p>
                    </div>
                    <button
                      type="button"
                      data-testid={`install-pack-${pack.id}`}
                      onClick={() => void handleToggleInstall(pack)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        installed
                          ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-indigo-600 text-white hover:bg-indigo-500'
                      }`}
                    >
                      {installed ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>{t('hub.installedBtn')}</span>
                        </>
                      ) : (
                        <>
                          <PackagePlus className="h-3.5 w-3.5" />
                          <span>{t('hub.installBtn')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {pack.stamps && pack.stamps.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {pack.stamps.map((stamp) => (
                        <div
                          key={stamp.id}
                          className="flex flex-col items-center rounded-lg border border-zinc-200/80 bg-white p-2 text-center dark:border-zinc-800 dark:bg-zinc-900"
                        >
                          <StampSvgPreview stamp={stamp} />
                          <span className="mt-1.5 line-clamp-1 text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                            {isKo && stamp.nameKo ? stamp.nameKo : stamp.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Tab 2: Template Packs */}
        {tab === 'templates' && (
          <div className="space-y-3">
            {allTemplatePacks.map((pack) => {
              const installed = installedIds.has(pack.id)
              const title = isKo && pack.titleKo ? pack.titleKo : pack.title
              const desc = isKo && pack.descriptionKo ? pack.descriptionKo : pack.description
              return (
                <div
                  key={pack.id}
                  data-pack-id={pack.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {title}
                        </h3>
                        <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {pack.templates?.length ?? 0} templates
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{desc}</p>
                    </div>
                    <button
                      type="button"
                      data-testid={`install-pack-${pack.id}`}
                      onClick={() => void handleToggleInstall(pack)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        installed
                          ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-indigo-600 text-white hover:bg-indigo-500'
                      }`}
                    >
                      {installed ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>{t('hub.installedBtn')}</span>
                        </>
                      ) : (
                        <>
                          <PackagePlus className="h-3.5 w-3.5" />
                          <span>{t('hub.installBtn')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {pack.templates && pack.templates.length > 0 && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {pack.templates.map((tpl) => {
                        const tplTitle = isKo && tpl.titleKo ? tpl.titleKo : tpl.title
                        const tplBadge = isKo && tpl.badgeKo ? tpl.badgeKo : tpl.badge
                        const tplDesc = isKo && tpl.descriptionKo ? tpl.descriptionKo : tpl.description
                        return (
                          <div
                            key={tpl.id}
                            className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900"
                          >
                            <div>
                              <div className="mb-1 flex items-center justify-between gap-1">
                                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                  {tplTitle}
                                </span>
                                <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                                  {tplBadge}
                                </span>
                              </div>
                              <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                                {tplDesc}
                              </p>
                            </div>
                            <button
                              type="button"
                              data-testid={`use-community-tpl-${tpl.id}`}
                              onClick={() => {
                                loadCommunityTemplate(tpl)
                                showToast(t('project.templateLoaded', { title: tplTitle }))
                                onClose()
                              }}
                              className="mt-2.5 inline-flex items-center justify-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-indigo-500 dark:hover:text-white"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>{t('project.useTemplateBtn')}</span>
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Tab 3: Install from URL / JSON & Export Pack */}
        {tab === 'import' && (
          <div className="space-y-4">
            {errorMsg && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {/* Install from URL */}
            <div className="rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                {t('hub.installUrlTitle')}
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('hub.installUrlDesc')}
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  data-testid="hub-url-input"
                  value={packUrl}
                  onChange={(e) => setPackUrl(e.target.value)}
                  placeholder="https://github.com/org/repo/blob/main/packs/my-pack.frameiea-pack.json"
                  className="flex-1 rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
                />
                <button
                  type="button"
                  data-testid="hub-install-url-btn"
                  disabled={!packUrl.trim() || installingUrl}
                  onClick={() => void handleInstallUrl()}
                  className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{t('hub.installUrlBtn')}</span>
                </button>
              </div>
            </div>

            {/* Install from JSON Paste or File */}
            <div className="rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                  {t('hub.installJsonTitle')}
                </h3>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800">
                  <Upload className="h-3 w-3 text-indigo-500" />
                  <span>{t('hub.uploadPackFile')}</span>
                  <input
                    type="file"
                    accept=".json,.frameiea-pack.json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      void handleUploadPackFile(file)
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={4}
                data-testid="hub-json-textarea"
                value={packJson}
                onChange={(e) => setPackJson(e.target.value)}
                placeholder='{"spec": "frameiea-pack/1.0", "kind": "stamp_pack", "title": "...", "stamps": [...]}'
                className="mt-2 w-full rounded-lg border border-zinc-200 bg-transparent p-2 font-mono text-[11px] focus:border-indigo-500 focus:outline-none dark:border-zinc-700"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  data-testid="hub-install-json-btn"
                  disabled={!packJson.trim()}
                  onClick={() => void handleInstallJson()}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>{t('hub.installJsonBtn')}</span>
                </button>
              </div>
            </div>

            {/* Export Current Storyboard as Shareable Pack */}
            <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/20 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  {t('hub.exportPackTitle')}
                </h3>
                <p className="mt-0.5 text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                  {t('hub.exportPackDesc')}
                </p>
              </div>
              <button
                type="button"
                data-testid="hub-export-pack-btn"
                onClick={handleExportCurrentAsPack}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 dark:border-indigo-800 dark:bg-zinc-900 dark:text-indigo-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('hub.exportPackBtn')}</span>
              </button>
            </div>

            {/* Installed Packs Summary */}
            {installedCommunityPacks.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  {t('hub.installedSection')}
                </h4>
                {installedCommunityPacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">{pack.title}</span>
                      <span className="ml-1.5 text-[10px] text-zinc-500">
                        ({pack.kind === 'stamp_pack' ? 'Stamps' : 'Templates'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void uninstallCommunityPack(pack.id)}
                      className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40"
                      title={t('hub.uninstallBtn')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
