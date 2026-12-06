/**
 * AUF Middleware Adapter Registry ($N + M$ Hub-and-Spoke Architecture).
 */
export * from '@/core/adapters/types'
export * from '@/core/adapters/otio'
export * from '@/core/adapters/psd'
export * from '@/core/adapters/openRaster'
export * from '@/core/adapters/fountain'
export * from '@/core/adapters/fdx'
export * from '@/core/adapters/jsonCanvas'
export * from '@/core/adapters/comfyui'
export * from '@/core/adapters/capcut'
export * from '@/core/adapters/storyboarder'
export * from '@/core/adapters/divina'
export * from '@/core/adapters/csvConform'

import { CAPCUT_ADAPTER_DESCRIPTOR } from '@/core/adapters/capcut'
import { COMFYUI_ADAPTER_DESCRIPTOR } from '@/core/adapters/comfyui'
import { CSV_CONFORM_ADAPTER_DESCRIPTOR } from '@/core/adapters/csvConform'
import { DIVINA_ADAPTER_DESCRIPTOR } from '@/core/adapters/divina'
import { FDX_ADAPTER_DESCRIPTOR } from '@/core/adapters/fdx'
import { FOUNTAIN_ADAPTER_DESCRIPTOR } from '@/core/adapters/fountain'
import { JSON_CANVAS_ADAPTER_DESCRIPTOR } from '@/core/adapters/jsonCanvas'
import { OPENRASTER_ADAPTER_DESCRIPTOR } from '@/core/adapters/openRaster'
import { OTIO_ADAPTER_DESCRIPTOR } from '@/core/adapters/otio'
import { PSD_ADAPTER_DESCRIPTOR } from '@/core/adapters/psd'
import { STORYBOARDER_ADAPTER_DESCRIPTOR } from '@/core/adapters/storyboarder'
import type { AdapterFormatDescriptor } from '@/core/adapters/types'

export const REGISTERED_ADAPTERS: AdapterFormatDescriptor[] = [
  OTIO_ADAPTER_DESCRIPTOR,
  PSD_ADAPTER_DESCRIPTOR,
  OPENRASTER_ADAPTER_DESCRIPTOR,
  FOUNTAIN_ADAPTER_DESCRIPTOR,
  FDX_ADAPTER_DESCRIPTOR,
  JSON_CANVAS_ADAPTER_DESCRIPTOR,
  COMFYUI_ADAPTER_DESCRIPTOR,
  CAPCUT_ADAPTER_DESCRIPTOR,
  STORYBOARDER_ADAPTER_DESCRIPTOR,
  DIVINA_ADAPTER_DESCRIPTOR,
  CSV_CONFORM_ADAPTER_DESCRIPTOR,
]
