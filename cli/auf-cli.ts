#!/usr/bin/env node
/**
 * `auf` CLI — Universal $N + M$ Storyboard Middleware CLI (Pandoc for Storyboards).
 *
 * Commands:
 *   auf validate <file.auf.json|file.aufz>
 *   auf inspect  <file.auf.json|file.aufz|file.otio|file.psd|...>
 *   auf convert  <input> --to <auf|aufv2|aufz|otio|otioz|psd|ora|fountain|fdx|canvas|comfy|srt> [-o <out>] [--format <id>]
 *   auf conform  <base.auf.json|base.aufz> <edited.otio|edited.otioz|edited.fountain> [-o <out>]
 *   auf schema   [-o <out>]
 *   auf adapters
 */
import fsSync from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  AUF_ASSET_URI_PREFIX,
  binaryToDataUrl,
  compileComfyWorkflowBatch,
  compileUniversalAiVideoManifest,
  conformStoryboardFromCsv,
  conformStoryboardFromFountain,
  conformStoryboardFromOtio,
  exportStoryboardToCapCutDraft,
  exportStoryboardToCapCutDraftZip,
  exportStoryboardToConformCsv,
  exportStoryboardToDivinaPackage,
  exportStoryboardToFdx,
  exportStoryboardToFountain,
  exportStoryboardToJsonCanvas,
  exportStoryboardToOpenRaster,
  exportStoryboardToOtio,
  exportStoryboardToOtioz,
  exportStoryboardToPsd,
  exportStoryboardToStoryboarder,
  extensionToMime,
  formatAllCutsForExternalTool,
  generateAufV3JsonSchema,
  generateSrtFromDoc,
  importFdxToStoryboard,
  importFountainToStoryboard,
  importJsonCanvasToStoryboard,
  importOtioToStoryboard,
  importStoryboarderToStoryboard,
  inspectPsdBytes,
  isFrameieaFormatId,
  isZipBytes,
  packAufArchive,
  parseStoryboardDocument,
  readOtioPayload,
  REGISTERED_ADAPTERS,
  serializeJsonCanvas,
  serializeOtioTimeline,
  serializeStoryboardDocument,
  unpackAufArchive,
  type AiVideoEngineId,
  type FrameieaFormatId,
  type PromptOutputMode,
  type StoryboardDocument,
} from '@/core/auf'

export interface CliIo {
  stdout: (msg: string) => void
  stderr: (msg: string) => void
}

const DEFAULT_IO: CliIo = {
  stdout: (msg) => process.stdout.write(`${msg}\n`),
  stderr: (msg) => process.stderr.write(`${msg}\n`),
}

function getFlagValue(args: string[], flag: string, shortFlag?: string): string | undefined {
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === flag || (shortFlag && args[i] === shortFlag)) {
      return args[i + 1]
    }
  }
  return undefined
}

async function resolveLocalAufAssetToDataUrl(
  uri: string,
  baseDir: string,
  cache: Map<string, string | null>,
): Promise<string | null> {
  if (!uri.startsWith(AUF_ASSET_URI_PREFIX)) return null
  if (cache.has(uri)) return cache.get(uri) ?? null
  const relPath = uri.slice(AUF_ASSET_URI_PREFIX.length).replace(/^\/+/, '')
  const resolvedBase = path.resolve(baseDir)
  const fullPath = path.resolve(resolvedBase, relPath)
  const relative = path.relative(resolvedBase, fullPath)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    cache.set(uri, null)
    return null
  }
  try {
    const bytes = new Uint8Array(await fs.readFile(fullPath))
    const mime = extensionToMime(path.extname(fullPath))
    const dataUrl = binaryToDataUrl(bytes, mime)
    cache.set(uri, dataUrl)
    return dataUrl
  } catch {
    cache.set(uri, null)
    return null
  }
}

async function hydrateLocalWorkspaceAssets(
  doc: StoryboardDocument,
  baseDir: string,
): Promise<StoryboardDocument> {
  const cache = new Map<string, string | null>()
  let changed = false

  const nextCuts = await Promise.all(
    doc.cuts.map(async (cut) => {
      let cutChanged = false
      const nextCandidates = await Promise.all(
        cut.visuals.candidates.map(async (cand) => {
          const hydrated = await resolveLocalAufAssetToDataUrl(cand.url, baseDir, cache)
          if (!hydrated) return cand
          cutChanged = true
          changed = true
          return { ...cand, url: hydrated }
        }),
      )
      return cutChanged
        ? { ...cut, visuals: { ...cut.visuals, candidates: nextCandidates } }
        : cut
    }),
  )

  if (!changed) return doc
  return { ...doc, cuts: nextCuts }
}

async function loadAnyStoryboardFromPath(
  filePath: string,
  opts: { hydrateLocalAssets?: boolean } = {},
): Promise<{ doc: StoryboardDocument; sourceKind: string }> {
  const rawBytes = new Uint8Array(await fs.readFile(filePath))
  const lower = filePath.toLowerCase()

  if (isZipBytes(rawBytes)) {
    const otioAttempt = await readOtioPayload(rawBytes)
    if (otioAttempt.ok) {
      const imp = importOtioToStoryboard(otioAttempt.otioText)
      if (!imp.ok) throw new Error(imp.reason)
      return { doc: imp.doc, sourceKind: 'otioz' }
    }
    const unpacked = await unpackAufArchive(rawBytes)
    if (!unpacked.ok) throw new Error(unpacked.reason)
    return { doc: unpacked.doc, sourceKind: 'aufz' }
  }

  const text = new TextDecoder().decode(rawBytes)
  const trimmed = text.trim()

  if (lower.endsWith('.fdx') || /<FinalDraft\b/i.test(trimmed)) {
    const imp = importFdxToStoryboard(text)
    if (!imp.ok) throw new Error(imp.reason)
    return { doc: imp.doc, sourceKind: 'fdx' }
  }

  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(text) as Record<string, unknown>
    if (typeof parsed.OTIO_SCHEMA === 'string' && parsed.OTIO_SCHEMA.startsWith('Timeline.')) {
      const imp = importOtioToStoryboard(text)
      if (!imp.ok) throw new Error(imp.reason)
      return { doc: imp.doc, sourceKind: 'otio' }
    }
    if (Array.isArray(parsed.boards) && parsed.formatVersion === undefined) {
      const imp = importStoryboarderToStoryboard(text, path.basename(filePath, path.extname(filePath)))
      if (!imp.ok) throw new Error(imp.reason)
      return { doc: imp.doc, sourceKind: 'storyboarder' }
    }
    if (Array.isArray(parsed.nodes) && parsed.formatVersion === undefined) {
      const imp = importJsonCanvasToStoryboard(text)
      if (!imp.ok) throw new Error(imp.reason)
      return { doc: imp.doc, sourceKind: 'json-canvas' }
    }
    const res = parseStoryboardDocument(text)
    if (!res.ok) throw new Error(res.reason)
    const hydratedDoc = opts.hydrateLocalAssets
      ? await hydrateLocalWorkspaceAssets(res.doc, path.dirname(path.resolve(filePath)))
      : res.doc
    return {
      doc: hydratedDoc,
      sourceKind: res.migratedFromVersion === 2 ? 'auf-v2' : 'auf-v3',
    }
  }

  if (lower.endsWith('.fountain') || /^(?:INT|EXT)\./im.test(text) || /\/\*\s*auf:cut=/i.test(text)) {
    const imp = importFountainToStoryboard(text)
    if (!imp.ok) throw new Error(imp.reason)
    return { doc: imp.doc, sourceKind: 'fountain' }
  }

  throw new Error(`Unsupported input format for "${filePath}".`)
}

export async function runAufCli(argv: string[], io: CliIo = DEFAULT_IO): Promise<number> {
  const [command, ...rest] = argv

  if (!command || command === '--help' || command === '-h' || command === 'help') {
    io.stdout(
      [
        'AUF v3 Middleware CLI (Frameiea)',
        '',
        'Usage:',
        '  auf validate <file.auf.json|file.aufz>',
        '  auf inspect  <file>',
        '  auf convert  <input> --to <auf|aufv2|aufz|otio|otioz|psd|ora|fountain|fdx|canvas|comfy|capcut|capcutzip|storyboarder|divina|csv|srt|veo|kling|seedance|hailuo|runway|sora> [-o <output>] [--format <webtoon|film|shorts|sns|animation>] [--mode <paste_ready|multishot|structured|manifest>]',
        '  auf conform  <base.auf.json|base.aufz> <edited.otio|edited.otioz|edited.fountain|edited.csv> [-o <output>]',
        '  auf schema   [-o <output>]',
        '  auf adapters',
      ].join('\n'),
    )
    return 0
  }

  try {
    if (command === 'adapters') {
      io.stdout(JSON.stringify(REGISTERED_ADAPTERS, null, 2))
      return 0
    }

    if (command === 'schema') {
      const outPath = getFlagValue(rest, '--output', '-o')
      const schemaText = `${JSON.stringify(generateAufV3JsonSchema(), null, 2)}\n`
      if (outPath) {
        await fs.mkdir(path.dirname(path.resolve(outPath)), { recursive: true })
        await fs.writeFile(outPath, schemaText, 'utf-8')
        io.stdout(`Wrote AUF v3 JSON Schema to ${outPath}`)
      } else {
        io.stdout(schemaText)
      }
      return 0
    }

    if (command === 'validate') {
      const filePath = rest[0]
      if (!filePath) {
        io.stderr('Missing file path: auf validate <file>')
        return 1
      }
      const bytes = new Uint8Array(await fs.readFile(filePath))
      if (isZipBytes(bytes)) {
        const res = await unpackAufArchive(bytes)
        if (!res.ok) {
          io.stderr(`INVALID: ${res.reason}`)
          return 1
        }
        io.stdout(
          JSON.stringify(
            {
              valid: true,
              container: 'aufz',
              formatVersion: res.doc.formatVersion,
              spec: res.doc.spec,
              title: res.doc.title,
              cuts: res.doc.cuts.length,
              restoredAssets: res.restoredAssetsCount,
              migratedFromVersion: res.migratedFromVersion ?? null,
            },
            null,
            2,
          ),
        )
        return 0
      }

      const raw = new TextDecoder().decode(bytes)
      const res = parseStoryboardDocument(raw)
      if (!res.ok) {
        io.stderr(`INVALID: ${res.reason}`)
        return 1
      }
      io.stdout(
        JSON.stringify(
          {
            valid: true,
            container: 'auf.json',
            formatVersion: res.doc.formatVersion,
            spec: res.doc.spec,
            title: res.doc.title,
            cuts: res.doc.cuts.length,
            extensionsUsed: res.doc.extensionsUsed ?? [],
            migratedFromVersion: res.migratedFromVersion ?? null,
          },
          null,
          2,
        ),
      )
      return 0
    }

    if (command === 'inspect') {
      const filePath = rest[0]
      if (!filePath) {
        io.stderr('Missing file path: auf inspect <file>')
        return 1
      }
      if (filePath.toLowerCase().endsWith('.psd') || filePath.toLowerCase().endsWith('.psb')) {
        const bytes = new Uint8Array(await fs.readFile(filePath))
        io.stdout(JSON.stringify({ sourceKind: 'psd', ...inspectPsdBytes(bytes) }, null, 2))
        return 0
      }
      const { doc, sourceKind } = await loadAnyStoryboardFromPath(filePath)
      io.stdout(
        JSON.stringify(
          {
            sourceKind,
            formatVersion: doc.formatVersion,
            spec: doc.spec,
            id: doc.id,
            title: doc.title,
            activeFormat: doc.activeFormat ?? null,
            fps: doc.fps,
            timing: doc.timing ?? null,
            cutCount: doc.cuts.length,
            sceneCount: doc.scenes?.length ?? 0,
            assetCount: Object.keys(doc.assets ?? {}).length,
            extensionsUsed: doc.extensionsUsed ?? [],
          },
          null,
          2,
        ),
      )
      return 0
    }

    if (command === 'convert') {
      const inputPath = rest[0]
      const target = getFlagValue(rest, '--to', '-t')?.toLowerCase()
      const outPath = getFlagValue(rest, '--output', '-o')
      const fmtFlag = getFlagValue(rest, '--format', '-f')
      const modeFlag = getFlagValue(rest, '--mode', '-m')?.toLowerCase()
      const formatId: FrameieaFormatId | undefined = isFrameieaFormatId(fmtFlag)
        ? fmtFlag
        : undefined

      if (!inputPath || !target) {
        io.stderr('Usage: auf convert <input> --to <target> [-o <output>] [--format <id>]')
        return 1
      }

      const { doc } = await loadAnyStoryboardFromPath(inputPath, { hydrateLocalAssets: true })
      let outData: string | Uint8Array
      let report: unknown = null

      switch (target) {
        case 'auf':
        case 'aufv3':
          outData = `${serializeStoryboardDocument(doc, { targetVersion: 3, pretty: true })}\n`
          break
        case 'aufv2':
          outData = `${serializeStoryboardDocument(doc, { targetVersion: 2, pretty: true })}\n`
          break
        case 'aufz': {
          const packed = await packAufArchive(doc)
          outData = packed.bytes
          report = packed.manifest
          break
        }
        case 'otio': {
          const res = exportStoryboardToOtio(doc, { formatId })
          outData = `${serializeOtioTimeline(res.output, true)}\n`
          report = res.report
          break
        }
        case 'otioz': {
          const res = await exportStoryboardToOtioz(doc, { formatId })
          outData = res.output
          report = res.report
          break
        }
        case 'psd': {
          const res = exportStoryboardToPsd(doc, { formatId })
          outData = res.output
          report = res.report
          break
        }
        case 'ora': {
          const res = await exportStoryboardToOpenRaster(doc, { formatId })
          outData = res.output
          report = res.report
          break
        }
        case 'fountain': {
          const res = exportStoryboardToFountain(doc, { formatId })
          outData = res.output
          report = res.report
          break
        }
        case 'fdx': {
          const res = exportStoryboardToFdx(doc)
          outData = res.output
          report = res.report
          break
        }
        case 'canvas': {
          const res = exportStoryboardToJsonCanvas(doc, { formatId })
          outData = `${serializeJsonCanvas(res.output, true)}\n`
          report = res.report
          break
        }
        case 'comfy': {
          const res = compileComfyWorkflowBatch(doc, { formatId, preset: 'flf2v_video' })
          outData = `${JSON.stringify(res.output, null, 2)}\n`
          report = res.report
          break
        }
        case 'capcut': {
          const res = exportStoryboardToCapCutDraft(doc, { formatId })
          outData = `${JSON.stringify(res.output, null, 2)}\n`
          report = res.report
          break
        }
        case 'capcutzip': {
          const res = await exportStoryboardToCapCutDraftZip(doc, { formatId })
          outData = res.output
          report = res.report
          break
        }
        case 'storyboarder': {
          const res = exportStoryboardToStoryboarder(doc, { formatId })
          outData = `${JSON.stringify(res.output, null, 2)}\n`
          report = res.report
          break
        }
        case 'divina': {
          const res = await exportStoryboardToDivinaPackage(doc, { formatId })
          outData = res.output
          report = res.report
          break
        }
        case 'csv': {
          const res = exportStoryboardToConformCsv(doc, { formatId })
          outData = res.output
          report = res.report
          break
        }
        case 'srt':
          outData = generateSrtFromDoc(doc, formatId)
          break
        case 'veo':
        case 'kling':
        case 'seedance':
        case 'hailuo':
        case 'runway':
        case 'sora': {
          const engineMap: Record<string, AiVideoEngineId> = {
            veo: 'veo_video',
            kling: 'kling_video',
            seedance: 'seedance_video',
            hailuo: 'hailuo_video',
            runway: 'runway_video',
            sora: 'sora_video',
          }
          const engineId = engineMap[target]
          if (modeFlag === 'manifest') {
            const manifest = compileUniversalAiVideoManifest(doc, engineId, { formatId })
            outData = `${JSON.stringify(manifest, null, 2)}\n`
            report = manifest.compatibility
          } else {
            const promptMode: PromptOutputMode =
              modeFlag === 'multishot' || modeFlag === 'structured' || modeFlag === 'paste_ready'
                ? modeFlag
                : 'paste_ready'
            outData = `${formatAllCutsForExternalTool(doc, engineId, { formatId, mode: promptMode })}\n`
            report = { engineId, mode: promptMode }
          }
          break
        }
        default:
          io.stderr(`Unknown target format "${target}".`)
          return 1
      }

      if (outPath) {
        await fs.mkdir(path.dirname(path.resolve(outPath)), { recursive: true })
        await fs.writeFile(outPath, outData)
        io.stdout(JSON.stringify({ ok: true, outputPath: outPath, target, report }, null, 2))
      } else if (typeof outData === 'string') {
        io.stdout(outData)
      } else {
        io.stderr(`Binary output "${target}" requires -o <outputPath>.`)
        return 1
      }
      return 0
    }

    if (command === 'conform') {
      const basePath = rest[0]
      const patchPath = rest[1]
      const outPath = getFlagValue(rest, '--output', '-o')
      if (!basePath || !patchPath) {
        io.stderr(
          'Usage: auf conform <base.auf.json|base.aufz> <edited.otio|edited.fountain|edited.csv> [-o <out>]',
        )
        return 1
      }
      const { doc: baseDoc } = await loadAnyStoryboardFromPath(basePath)
      const patchBytes = new Uint8Array(await fs.readFile(patchPath))

      let conformedDoc: StoryboardDocument
      let matchedCuts: number

      if (patchPath.toLowerCase().endsWith('.fountain')) {
        const text = new TextDecoder().decode(patchBytes)
        const res = conformStoryboardFromFountain(baseDoc, text)
        if (!res.ok) {
          io.stderr(`CONFORM FAILED: ${res.reason}`)
          return 1
        }
        conformedDoc = res.doc
        matchedCuts = res.matchedCuts
      } else if (patchPath.toLowerCase().endsWith('.csv')) {
        const text = new TextDecoder().decode(patchBytes)
        const res = conformStoryboardFromCsv(baseDoc, text)
        if (!res.ok) {
          io.stderr(`CONFORM FAILED: ${res.reason}`)
          return 1
        }
        conformedDoc = res.doc
        matchedCuts = res.matchedCuts
      } else {
        const payload = await readOtioPayload(patchBytes)
        if (!payload.ok) {
          io.stderr(`CONFORM FAILED: ${payload.reason}`)
          return 1
        }
        const res = conformStoryboardFromOtio(baseDoc, payload.otioText)
        if (!res.ok) {
          io.stderr(`CONFORM FAILED: ${res.reason}`)
          return 1
        }
        conformedDoc = res.doc
        matchedCuts = res.matchedCuts
      }

      const serialized = `${serializeStoryboardDocument(conformedDoc, { pretty: true })}\n`
      if (outPath) {
        await fs.mkdir(path.dirname(path.resolve(outPath)), { recursive: true })
        await fs.writeFile(outPath, serialized, 'utf-8')
        io.stdout(JSON.stringify({ ok: true, matchedCuts, outputPath: outPath }, null, 2))
      } else {
        io.stdout(serialized)
      }
      return 0
    }

    io.stderr(`Unknown command "${command}". Run "auf --help" for usage.`)
    return 1
  } catch (err) {
    io.stderr(err instanceof Error ? err.message : String(err))
    return 1
  }
}

function getDirectCliArgs(): string[] | null {
  if (typeof process === 'undefined' || process.env.VITEST || !process.argv[1]) {
    return null
  }
  const normalize = (p: string) => {
    let resolved = path.resolve(p)
    try {
      resolved = fsSync.realpathSync(resolved)
    } catch {
      // keep resolved path
    }
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved
  }
  const selfPath = normalize(fileURLToPath(import.meta.url))
  const baseSelf = path.basename(selfPath)

  // Direct execution: `node dist-sdk/auf-cli.mjs ...` or `auf ...`
  const arg1 = normalize(process.argv[1])
  const base1 = path.basename(arg1)
  if (arg1 === selfPath || base1 === baseSelf || base1 === 'auf' || base1 === 'auf.cmd') {
    return process.argv.slice(2)
  }

  // Wrapper execution: `vite-node cli/auf-cli.ts ...` or `tsx cli/auf-cli.ts ...`
  if (process.argv[2]) {
    const arg2 = normalize(process.argv[2])
    if (arg2 === selfPath || path.basename(arg2) === baseSelf) {
      return process.argv.slice(3)
    }
  }

  return null
}

const directCliArgs = getDirectCliArgs()
if (directCliArgs !== null) {
  runAufCli(directCliArgs).then((code) => {
    process.exitCode = code
  })
}
