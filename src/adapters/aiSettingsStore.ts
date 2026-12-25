/**
 * Local-only BYOK AI & Local ComfyUI settings store.
 *
 * Security & privacy guardrail:
 * - Keys are stored strictly in the user's browser `localStorage` (`frameiea:ai-settings:v1`).
 * - Keys are NEVER written to `StoryboardDocument`, `.auf.json`, `.aufz`, or `#share=` URLs.
 */
import type { ComfyWorkflowPreset } from '@/core/adapters/comfyui'
import type { AiProviderId } from '@/core/aiGeneration'

export const AI_SETTINGS_STORAGE_KEY = 'frameiea:ai-settings:v1'

export interface LocalAiSettings {
  activeProvider: AiProviderId
  gemini: {
    apiKey: string
    model: string
  }
  openai: {
    apiKey: string
    model: string
    baseUrl: string
  }
  fal: {
    apiKey: string
    model: string
  }
  customOpenAi: {
    apiKey: string
    model: string
    baseUrl: string
  }
  comfyui: {
    baseUrl: string
    preset: ComfyWorkflowPreset
    checkpoint: string
    customTemplateJson: string
  }
}

export const DEFAULT_CUSTOM_BASE_URL = 'http://127.0.0.1:8000/v1'

export const DEFAULT_LOCAL_AI_SETTINGS: LocalAiSettings = {
  activeProvider: 'gemini_image',
  gemini: {
    apiKey: '',
    model: 'gemini-2.5-flash-image',
  },
  openai: {
    apiKey: '',
    model: 'gpt-image-1',
    baseUrl: 'https://api.openai.com/v1',
  },
  fal: {
    apiKey: '',
    model: 'fal-ai/flux/schnell',
  },
  customOpenAi: {
    apiKey: '',
    model: 'flux-schnell',
    baseUrl: DEFAULT_CUSTOM_BASE_URL,
  },
  comfyui: {
    baseUrl: 'http://127.0.0.1:8188',
    preset: 't2i_sdxl',
    checkpoint: 'sd_xl_base_1.0.safetensors',
    customTemplateJson: '',
  },
}

function mergeSettings(raw: Partial<LocalAiSettings> | null | undefined): LocalAiSettings {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_LOCAL_AI_SETTINGS)
  const validProviders: AiProviderId[] = [
    'gemini_image',
    'openai_image',
    'fal_media',
    'comfyui_local',
    'custom_openai',
  ]
  const activeProvider = validProviders.includes(raw.activeProvider as AiProviderId)
    ? (raw.activeProvider as AiProviderId)
    : DEFAULT_LOCAL_AI_SETTINGS.activeProvider

  return {
    activeProvider,
    gemini: {
      apiKey: typeof raw.gemini?.apiKey === 'string' ? raw.gemini.apiKey : '',
      model:
        typeof raw.gemini?.model === 'string' && raw.gemini.model.trim()
          ? raw.gemini.model.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.gemini.model,
    },
    openai: {
      apiKey: typeof raw.openai?.apiKey === 'string' ? raw.openai.apiKey : '',
      model:
        typeof raw.openai?.model === 'string' && raw.openai.model.trim()
          ? raw.openai.model.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.openai.model,
      baseUrl:
        typeof raw.openai?.baseUrl === 'string' && raw.openai.baseUrl.trim()
          ? raw.openai.baseUrl.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.openai.baseUrl,
    },
    fal: {
      apiKey: typeof raw.fal?.apiKey === 'string' ? raw.fal.apiKey : '',
      model:
        typeof raw.fal?.model === 'string' && raw.fal.model.trim()
          ? raw.fal.model.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.fal.model,
    },
    customOpenAi: {
      apiKey: typeof raw.customOpenAi?.apiKey === 'string' ? raw.customOpenAi.apiKey : '',
      model:
        typeof raw.customOpenAi?.model === 'string' && raw.customOpenAi.model.trim()
          ? raw.customOpenAi.model.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.customOpenAi.model,
      baseUrl:
        typeof raw.customOpenAi?.baseUrl === 'string' && raw.customOpenAi.baseUrl.trim()
          ? raw.customOpenAi.baseUrl.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.customOpenAi.baseUrl,
    },
    comfyui: {
      baseUrl:
        typeof raw.comfyui?.baseUrl === 'string' && raw.comfyui.baseUrl.trim()
          ? raw.comfyui.baseUrl.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.comfyui.baseUrl,
      preset:
        raw.comfyui?.preset === 't2i_sdxl' ||
        raw.comfyui?.preset === 'flf2v_video' ||
        raw.comfyui?.preset === 'custom_template'
          ? raw.comfyui.preset
          : DEFAULT_LOCAL_AI_SETTINGS.comfyui.preset,
      checkpoint:
        typeof raw.comfyui?.checkpoint === 'string' && raw.comfyui.checkpoint.trim()
          ? raw.comfyui.checkpoint.trim()
          : DEFAULT_LOCAL_AI_SETTINGS.comfyui.checkpoint,
      customTemplateJson:
        typeof raw.comfyui?.customTemplateJson === 'string' ? raw.comfyui.customTemplateJson : '',
    },
  }
}

export function loadLocalAiSettings(): LocalAiSettings {
  if (typeof window === 'undefined') return structuredClone(DEFAULT_LOCAL_AI_SETTINGS)
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_LOCAL_AI_SETTINGS)
    return mergeSettings(JSON.parse(raw) as Partial<LocalAiSettings>)
  } catch {
    return structuredClone(DEFAULT_LOCAL_AI_SETTINGS)
  }
}

export function saveLocalAiSettings(settings: LocalAiSettings): LocalAiSettings {
  const normalized = mergeSettings(settings)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(normalized))
    } catch {
      // ignore storage quota/privacy mode errors
    }
  }
  return normalized
}

export function clearLocalAiKeys(settings: LocalAiSettings): LocalAiSettings {
  const cleared: LocalAiSettings = {
    ...settings,
    gemini: { ...settings.gemini, apiKey: '' },
    openai: { ...settings.openai, apiKey: '' },
    fal: { ...settings.fal, apiKey: '' },
    customOpenAi: { ...settings.customOpenAi, apiKey: '' },
  }
  return saveLocalAiSettings(cleared)
}

export function isProviderConfigured(settings: LocalAiSettings, provider: AiProviderId): boolean {
  if (provider === 'gemini_image') return settings.gemini.apiKey.trim().length > 0
  if (provider === 'openai_image') return settings.openai.apiKey.trim().length > 0
  if (provider === 'fal_media') return settings.fal.apiKey.trim().length > 0
  if (provider === 'custom_openai') return settings.customOpenAi.baseUrl.trim().length > 0
  // Local ComfyUI needs only a baseUrl
  return settings.comfyui.baseUrl.trim().length > 0
}
