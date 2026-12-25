import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { DEFAULT_CUSTOM_BASE_URL, isProviderConfigured } from '@/adapters/aiSettingsStore'
import { checkComfyConnection, type ComfyConnectionStatus } from '@/adapters/comfyuiBridge'
import { Dialog } from '@/components/Dialog'
import type { ComfyWorkflowPreset } from '@/core/adapters/comfyui'
import type { AiProviderId } from '@/core/aiGeneration'
import { useT } from '@/i18n/useT'
import { useFrameieaStore } from '@/store/useFrameieaStore'

interface AiSettingsModalProps {
  open: boolean
  onClose: () => void
}

const PROVIDERS: Array<{
  id: AiProviderId
  title: string
  badge: string
}> = [
  { id: 'gemini_image', title: 'Google Gemini / Imagen', badge: 'BYOK' },
  { id: 'openai_image', title: 'OpenAI Images', badge: 'BYOK' },
  { id: 'fal_media', title: 'Fal.ai (Image & Video)', badge: 'BYOK' },
  { id: 'comfyui_local', title: 'Local ComfyUI', badge: 'Local GPU' },
  { id: 'custom_openai', title: 'Custom OpenAI-Compatible', badge: 'BYOK / Local' },
]

export function AiSettingsModal({ open, onClose }: AiSettingsModalProps) {
  const { aiSettings, updateAiSettings, clearAllAiKeys, showToast, askConfirm } = useFrameieaStore()
  const { t } = useT()
  const [selectedTab, setSelectedTab] = useState<AiProviderId>(aiSettings.activeProvider)
  const [comfyStatus, setComfyStatus] = useState<ComfyConnectionStatus | null>(null)
  const [checkingComfy, setCheckingComfy] = useState(false)

  useEffect(() => {
    if (!open) return
    setSelectedTab(aiSettings.activeProvider)
  }, [aiSettings.activeProvider, open])

  if (!open) return null

  const handleTestComfy = async () => {
    setCheckingComfy(true)
    try {
      const status = await checkComfyConnection(aiSettings.comfyui.baseUrl)
      setComfyStatus(status)
      if (status.online && status.checkpoints.length > 0 && !aiSettings.comfyui.checkpoint) {
        updateAiSettings({ comfyui: { ...aiSettings.comfyui, checkpoint: status.checkpoints[0] } })
      }
    } finally {
      setCheckingComfy(false)
    }
  }

  const handleClearKeys = async () => {
    const accepted = await askConfirm({
      title: t('confirm.clearKeysTitle'),
      body: t('confirm.clearKeysBody'),
      confirmLabel: t('confirm.delete'),
    })
    if (!accepted) return
    clearAllAiKeys()
    showToast(t('ai.keysCleared'))
  }

  return (
    <Dialog
      label={t('ai.settingsTitle')}
      onClose={onClose}
      testId="ai-settings-modal"
      className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 font-semibold">
          <Sparkles className="h-4 w-4 shrink-0 text-indigo-500" />
          <span className="truncate">{t('ai.settingsTitle')}</span>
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

      {/* Local-Only Privacy Notice */}
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/25 dark:text-emerald-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <div className="flex-1">
          <p className="font-semibold">{t('ai.privacyTitle')}</p>
          <p className="mt-0.5 text-emerald-800/80 dark:text-emerald-300/80">
            {t('ai.privacyDesc')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleClearKeys()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300/80 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:border-red-300 hover:text-red-600 dark:border-emerald-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <Trash2 className="h-3 w-3" />
          {t('ai.clearKeys')}
        </button>
      </div>

      {/* Provider Selector Pills */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {PROVIDERS.map((p) => {
          const active = selectedTab === p.id
          // Local servers come with a preset address, so only show them as ready once they are.
          const ready =
            p.id === 'comfyui_local'
              ? Boolean(comfyStatus?.online)
              : p.id === 'custom_openai'
                ? isProviderConfigured(aiSettings, p.id) &&
                  aiSettings.customOpenAi.baseUrl !== DEFAULT_CUSTOM_BASE_URL
                : isProviderConfigured(aiSettings, p.id)
          return (
            <button
              key={p.id}
              type="button"
              data-testid={`ai-provider-tab-${p.id}`}
              onClick={() => {
                setSelectedTab(p.id)
                updateAiSettings({ activeProvider: p.id })
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200'
                  : 'border-zinc-200 bg-zinc-50/70 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300'
              }`}
            >
              {p.id === 'comfyui_local' ? (
                <Cpu className="h-3.5 w-3.5" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              <span>{p.title}</span>
              {ready && (
                <span
                  role="img"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                  title={t('ai.providerReady')}
                  aria-label={t('ai.providerReady')}
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Provider Form */}
      <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 dark:border-zinc-800 dark:bg-zinc-950/40">
        {selectedTab === 'gemini_image' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {t('ai.apiKeyLabel')} (Google AI Studio)
              </label>
              <input
                type="password"
                autoComplete="off"
                data-testid="ai-gemini-key-input"
                value={aiSettings.gemini.apiKey}
                onChange={(e) =>
                  updateAiSettings({
                    gemini: { ...aiSettings.gemini, apiKey: e.target.value },
                  })
                }
                aria-label={`${t('ai.apiKeyLabel')} (Google AI Studio)`}
                placeholder="AIza..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {t('ai.modelLabel')}
              </label>
              <input
                aria-label={t('ai.modelLabel')}
                value={aiSettings.gemini.model}
                onChange={(e) =>
                  updateAiSettings({
                    gemini: { ...aiSettings.gemini, model: e.target.value },
                  })
                }
                placeholder="gemini-2.5-flash-image or imagen-3.0-generate-002"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
          </>
        )}

        {selectedTab === 'openai_image' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {t('ai.apiKeyLabel')} (OpenAI)
              </label>
              <input
                type="password"
                autoComplete="off"
                data-testid="ai-openai-key-input"
                value={aiSettings.openai.apiKey}
                onChange={(e) =>
                  updateAiSettings({
                    openai: { ...aiSettings.openai, apiKey: e.target.value },
                  })
                }
                aria-label={`${t('ai.apiKeyLabel')} (OpenAI)`}
                placeholder="sk-..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('ai.modelLabel')}
                </label>
                <input
                  aria-label={t('ai.modelLabel')}
                  value={aiSettings.openai.model}
                  onChange={(e) =>
                    updateAiSettings({
                      openai: { ...aiSettings.openai, model: e.target.value },
                    })
                  }
                  placeholder="gpt-image-1 or dall-e-3"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('ai.baseUrlLabel')}
                </label>
                <input
                  aria-label={t('ai.baseUrlLabel')}
                  value={aiSettings.openai.baseUrl}
                  onChange={(e) =>
                    updateAiSettings({
                      openai: { ...aiSettings.openai, baseUrl: e.target.value },
                    })
                  }
                  placeholder="https://api.openai.com/v1"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
            </div>
          </>
        )}

        {selectedTab === 'fal_media' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {t('ai.apiKeyLabel')} (Fal.ai Key)
              </label>
              <input
                type="password"
                autoComplete="off"
                data-testid="ai-fal-key-input"
                value={aiSettings.fal.apiKey}
                onChange={(e) =>
                  updateAiSettings({
                    fal: { ...aiSettings.fal, apiKey: e.target.value },
                  })
                }
                aria-label={`${t('ai.apiKeyLabel')} (Fal.ai)`}
                placeholder="fal_..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {t('ai.modelLabel')} (Image or Video endpoint)
              </label>
              <input
                value={aiSettings.fal.model}
                onChange={(e) =>
                  updateAiSettings({
                    fal: { ...aiSettings.fal, model: e.target.value },
                  })
                }
                aria-label={t('ai.modelLabel')}
                placeholder="fal-ai/flux/schnell or fal-ai/kling-video/v2/master/text-to-video"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
          </>
        )}

        {selectedTab === 'custom_openai' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {t('ai.baseUrlLabel')}
              </label>
              <input
                aria-label={t('ai.baseUrlLabel')}
                value={aiSettings.customOpenAi.baseUrl}
                onChange={(e) =>
                  updateAiSettings({
                    customOpenAi: { ...aiSettings.customOpenAi, baseUrl: e.target.value },
                  })
                }
                placeholder="http://127.0.0.1:8000/v1"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('ai.modelLabel')}
                </label>
                <input
                  aria-label={t('ai.modelLabel')}
                  value={aiSettings.customOpenAi.model}
                  onChange={(e) =>
                    updateAiSettings({
                      customOpenAi: { ...aiSettings.customOpenAi, model: e.target.value },
                    })
                  }
                  placeholder="flux-schnell"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('ai.apiKeyLabel')} ({t('ai.optional')})
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  value={aiSettings.customOpenAi.apiKey}
                  onChange={(e) =>
                    updateAiSettings({
                      customOpenAi: { ...aiSettings.customOpenAi, apiKey: e.target.value },
                    })
                  }
                  placeholder="Bearer token"
                  aria-label={`${t('ai.apiKeyLabel')} (${t('ai.optional')})`}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
            </div>
          </>
        )}

        {selectedTab === 'comfyui_local' && (
          <>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('ai.comfyUrlLabel')}
                </label>
                <input
                  aria-label={t('ai.comfyUrlLabel')}
                  data-testid="ai-comfy-url-input"
                  value={aiSettings.comfyui.baseUrl}
                  onChange={(e) =>
                    updateAiSettings({
                      comfyui: { ...aiSettings.comfyui, baseUrl: e.target.value },
                    })
                  }
                  placeholder="http://127.0.0.1:8188"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              <button
                type="button"
                data-testid="ai-comfy-test-btn"
                disabled={checkingComfy}
                onClick={() => void handleTestComfy()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {checkingComfy ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlugZap className="h-3.5 w-3.5" />
                )}
                <span>{t('ai.comfyTestBtn')}</span>
              </button>
            </div>

            {comfyStatus && (
              <div
                data-testid="ai-comfy-status"
                className={`flex items-start gap-2 rounded-lg border p-2.5 text-[11px] ${
                  comfyStatus.online
                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : 'border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200'
                }`}
              >
                {comfyStatus.online ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                )}
                <div className="min-w-0 flex-1">
                  {comfyStatus.online ? (
                    <span>
                      {t('ai.comfyOnline', {
                        count: comfyStatus.checkpoints.length,
                      })}
                      {comfyStatus.comfyVersion ? ` (v${comfyStatus.comfyVersion})` : ''}
                    </span>
                  ) : (
                    <div className="space-y-1">
                      <p>{comfyStatus.error || t('ai.comfyOffline')}</p>
                      {comfyStatus.corsHint && (
                        <p className="font-mono text-[11px]">
                          {t('ai.comfyCorsHint')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('ai.comfyPresetLabel')}
                </label>
                <select
                  aria-label={t('ai.comfyPresetLabel')}
                  value={aiSettings.comfyui.preset}
                  onChange={(e) =>
                    updateAiSettings({
                      comfyui: {
                        ...aiSettings.comfyui,
                        preset: e.target.value as ComfyWorkflowPreset,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <option value="t2i_sdxl">Text-to-Image (SDXL / Checkpoint)</option>
                  <option value="flf2v_video">FLF2V Video (Wan / LTX)</option>
                  <option value="custom_template">Custom API JSON Template</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('ai.comfyCheckpointLabel')}
                </label>
                <input
                  aria-label={t('ai.comfyCheckpointLabel')}
                  list="frameiea-comfy-checkpoints"
                  value={aiSettings.comfyui.checkpoint}
                  onChange={(e) =>
                    updateAiSettings({
                      comfyui: { ...aiSettings.comfyui, checkpoint: e.target.value },
                    })
                  }
                  placeholder="sd_xl_base_1.0.safetensors"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
                {comfyStatus?.checkpoints.length ? (
                  <datalist id="frameiea-comfy-checkpoints">
                    {comfyStatus.checkpoints.map((ckpt) => (
                      <option key={ckpt} value={ckpt} />
                    ))}
                  </datalist>
                ) : null}
              </div>
            </div>

            {aiSettings.comfyui.preset === 'custom_template' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  Custom ComfyUI API JSON (supports {'{{positive_prompt}}'}, {'{{negative_prompt}}'}, {'{{seed}}'}, {'{{width}}'}, {'{{height}}'})
                </label>
                <textarea
                  rows={5}
                  value={aiSettings.comfyui.customTemplateJson}
                  onChange={(e) =>
                    updateAiSettings({
                      comfyui: { ...aiSettings.comfyui, customTemplateJson: e.target.value },
                    })
                  }
                  aria-label="ComfyUI API JSON"
                  placeholder='{"1": {"class_type": "CLIPTextEncode", "inputs": {"text": "{{positive_prompt}}"}}}'
                  className="w-full rounded-lg border border-zinc-200 bg-white p-2 font-mono text-[11px] focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
            )}

            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {t('ai.comfyCorsHint')}
            </p>
          </>
        )}
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
        >
          {t('ai.doneBtn')}
        </button>
      </div>
    </Dialog>
  )
}
