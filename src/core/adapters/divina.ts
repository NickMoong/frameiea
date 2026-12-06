/**
 * Readium DiViNa (Digital Visual Narrative) + ComicInfo.xml Publishing Adapter for AUF v3.
 *
 * Implements the official W3C / Readium EDRLab DiViNa JSON Web Publication Manifest
 * (`application/divina+json`, `conformsTo: https://readium.org/webpub-manifest/profiles/divina`)
 * paired with `ComicInfo.xml` inside a `.divina` / `.cbz` archive for comics, manga, and
 * continuous vertical-scroll webtoons.
 *
 * Zero DOM dependencies — 100% pure TypeScript + JSZip.
 */
import JSZip from 'jszip'
import type { AdapterExportResult, AdapterFormatDescriptor } from '@/core/adapters/types'
import { mimeToExtension, parseDataUrl } from '@/core/archive'
import { aspectRatioHeightFactor, inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { getActiveCutVisual } from '@/core/schema'
import type { FrameieaFormatId, StoryboardCut, StoryboardDocument } from '@/types/storyboard'

export const DIVINA_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'divina',
  name: 'Readium DiViNa / Webtoon (.divina)',
  extensions: ['.divina', '.cbz'],
  supportsImport: false,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['Readium Readers', 'Thorium Reader', 'Komga', 'Kavita', 'Mihon / Tachiyomi'],
}

export const DIVINA_PROFILE_URI = 'https://readium.org/webpub-manifest/profiles/divina'
export const READIUM_CONTEXT_URI = 'https://readium.org/webpub-manifest/context.jsonld'

export interface DivinaReadingLink {
  href: string
  type: string
  width: number
  height: number
  title?: string
  rel?: string
  properties?: {
    page?: 'left' | 'right' | 'center'
  }
}

export interface DivinaManifest {
  '@context': string
  metadata: {
    '@type': string
    title: string
    identifier: string
    conformsTo: string
    language: string
    modified: string
    readingProgression: 'ttb' | 'ltr' | 'rtl'
    layout: 'scrolled' | 'fixed'
    numberOfPages: number
    description?: string
  }
  links: Array<{
    rel: string
    href: string
    type: string
    width?: number
    height?: number
  }>
  readingOrder: DivinaReadingLink[]
  resources: Array<{
    href: string
    type: string
  }>
}

export interface ExportDivinaOptions {
  formatId?: FrameieaFormatId
  language?: string
  widthPx?: number
  renderedPanelPngByCutId?: Record<string, Uint8Array>
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function resolveCutDivinaMedia(
  cut: StoryboardCut,
  opts: ExportDivinaOptions,
): { ext: string; mime: string; bytes: Uint8Array | null } {
  const rendered = opts.renderedPanelPngByCutId?.[cut.id]
  if (rendered && rendered.byteLength > 0) {
    return { ext: 'png', mime: 'image/png', bytes: rendered }
  }
  const activeVisual = getActiveCutVisual(cut)
  if (activeVisual?.url) {
    const parsed = parseDataUrl(activeVisual.url)
    if (parsed && parsed.bytes.byteLength > 0) {
      const ext = mimeToExtension(parsed.mime)
      return {
        ext: ext === 'bin' ? 'png' : ext,
        mime: parsed.mime || 'image/png',
        bytes: parsed.bytes,
      }
    }
  }
  return { ext: 'png', mime: 'image/png', bytes: null }
}

export function buildDivinaManifest(
  doc: StoryboardDocument,
  opts: ExportDivinaOptions = {},
): DivinaManifest {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)
  const isVerticalWebtoon = formatId === 'webtoon' || formatId === 'shorts'
  const widthPx = opts.widthPx ?? (formatId === 'webtoon' ? 800 : 1280)

  const readingOrder: DivinaReadingLink[] = doc.cuts.map((cut, idx) => {
    const view = projection.cuts[idx]
    const ratio = view?.effectiveAspectRatio ?? projection.meta.targetAspectRatio
    const height = Math.round(widthPx * aspectRatioHeightFactor(ratio))
    const code = `CUT_${String(idx + 1).padStart(3, '0')}`
    const media = resolveCutDivinaMedia(cut, opts)
    const title =
      cut.narrative.caption.trim() ||
      cut.narrative.action.trim().slice(0, 60) ||
      `Cut ${idx + 1}`

    return {
      href: `images/${code}.${media.ext}`,
      type: media.mime,
      width: widthPx,
      height,
      title,
      ...(idx === 0 ? { rel: 'cover' } : {}),
      properties: {
        page: 'center',
      },
    }
  })

  const cover = readingOrder[0]

  return {
    '@context': READIUM_CONTEXT_URI,
    metadata: {
      '@type': 'http://schema.org/VisualArtwork',
      title: doc.title || 'Untitled Visual Narrative',
      identifier: `urn:frameiea:${doc.id}`,
      conformsTo: DIVINA_PROFILE_URI,
      language: opts.language ?? 'en',
      modified: new Date(doc.updatedAt || Date.now()).toISOString(),
      readingProgression: isVerticalWebtoon ? 'ttb' : 'ltr',
      layout: isVerticalWebtoon ? 'scrolled' : 'fixed',
      numberOfPages: readingOrder.length,
      ...(doc.styleBible?.visualStyle ? { description: doc.styleBible.visualStyle } : {}),
    },
    links: [
      {
        rel: 'self',
        href: 'manifest.json',
        type: 'application/divina+json',
      },
      ...(cover
        ? [
            {
              rel: 'cover',
              href: cover.href,
              type: cover.type,
              width: cover.width,
              height: cover.height,
            },
          ]
        : []),
    ],
    readingOrder,
    resources: [
      {
        href: 'ComicInfo.xml',
        type: 'application/xml',
      },
    ],
  }
}

export function buildComicInfoXml(doc: StoryboardDocument, formatId: FrameieaFormatId): string {
  const isWebtoon = formatId === 'webtoon'
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    `  <Title>${escapeXml(doc.title || 'Untitled')}</Title>`,
    ...(doc.styleBible?.genre ? [`  <Genre>${escapeXml(doc.styleBible.genre)}</Genre>`] : []),
    ...(doc.styleBible?.visualStyle
      ? [`  <Summary>${escapeXml(doc.styleBible.visualStyle)}</Summary>`]
      : []),
    `  <PageCount>${doc.cuts.length}</PageCount>`,
    `  <Manga>${isWebtoon ? 'No' : 'Unknown'}</Manga>`,
    `  <Notes>Generated by Frameiea AUF v3 (${formatId})</Notes>`,
    '</ComicInfo>',
    '',
  ].join('\n')
}

/**
 * Packages a Readium DiViNa (`.divina` / CBZ-compatible ZIP) archive with
 * `manifest.json`, `ComicInfo.xml`, and `images/CUT_001.png`...
 */
export async function exportStoryboardToDivinaPackage(
  doc: StoryboardDocument,
  opts: ExportDivinaOptions = {},
): Promise<AdapterExportResult<Uint8Array>> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const manifest = buildDivinaManifest(doc, opts)
  const comicInfo = buildComicInfoXml(doc, formatId)

  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify(manifest, null, 2), { compression: 'DEFLATE' })
  zip.file('ComicInfo.xml', comicInfo, { compression: 'DEFLATE' })

  doc.cuts.forEach((cut, idx) => {
    const media = resolveCutDivinaMedia(cut, opts)
    if (media.bytes && media.bytes.byteLength > 0) {
      const code = `CUT_${String(idx + 1).padStart(3, '0')}`
      zip.file(`images/${code}.${media.ext}`, media.bytes, { compression: 'STORE' })
    }
  })

  const bytes = await zip.generateAsync({ type: 'uint8array' })

  return {
    ok: true,
    output: bytes,
    mimeType: 'application/divina+zip',
    suggestedExtension: '.divina',
    report: {
      adapterId: 'divina',
      targetLabel: DIVINA_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'title, language & readingProgression (ttb scrolled for webtoon)',
        'cuts -> readingOrder image manifest + ComicInfo.xml',
      ],
      approximatedFields: ['visuals.sketch & overlays (flattened into panel PNGs)'],
      droppedFields: ['direction.durationMs / animatic timing', 'inactive visual takes'],
      diagnostics: [],
    },
  }
}
