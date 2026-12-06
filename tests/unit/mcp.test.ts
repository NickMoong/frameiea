import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { IndexedDBAssetStore, type AssetKvBackend } from '@/adapters/assetStore'
import {
  FileSystemWorkspaceAdapter,
  type FsDirectoryHandleLike,
  type FsFileHandleLike,
  type FsWritableLike,
} from '@/adapters/fileSystemWorkspace'
import { parseStoryboardDocument } from '@/core/schema'
import { parseShareHash } from '@/core/shareLink'
// @ts-expect-error ESM JS module imported directly for cross-runtime compatibility verification
import { buildAufDocument, encodeFrameieaShareUrl, handleJsonRpcRequest } from '../../mcp/lib.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** Real disk-backed FsDirectoryHandleLike adapter so tests exercise FileSystemWorkspaceAdapter against MCP disk output. */
function makeDiskDirectoryHandle(dirPath: string): FsDirectoryHandleLike {
  const notFound = (name: string) => {
    const err = new Error(`NotFoundError: ${name}`)
    err.name = 'NotFoundError'
    return err
  }
  return {
    kind: 'directory',
    name: path.basename(dirPath),
    async getDirectoryHandle(name, options) {
      const target = path.join(dirPath, name)
      if (!fs.existsSync(target)) {
        if (options?.create) {
          fs.mkdirSync(target, { recursive: true })
        } else {
          throw notFound(target)
        }
      }
      return makeDiskDirectoryHandle(target)
    },
    async getFileHandle(name, options): Promise<FsFileHandleLike> {
      const target = path.join(dirPath, name)
      if (!fs.existsSync(target)) {
        if (!options?.create) throw notFound(target)
        fs.mkdirSync(path.dirname(target), { recursive: true })
        fs.writeFileSync(target, '')
      }
      return {
        kind: 'file',
        name,
        async getFile() {
          const buf = fs.readFileSync(target)
          const blob = new Blob([buf])
          return Object.assign(blob, {
            async text() {
              return buf.toString('utf8')
            },
            async arrayBuffer() {
              return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
            },
          })
        },
        async createWritable(): Promise<FsWritableLike> {
          const chunks: Uint8Array[] = []
          return {
            async write(data) {
              if (typeof data === 'string') {
                chunks.push(Buffer.from(data, 'utf8'))
              } else if (data instanceof Uint8Array) {
                chunks.push(data)
              } else if (data instanceof ArrayBuffer) {
                chunks.push(new Uint8Array(data))
              } else {
                chunks.push(new Uint8Array(await data.arrayBuffer()))
              }
            },
            async close() {
              fs.mkdirSync(path.dirname(target), { recursive: true })
              fs.writeFileSync(target, Buffer.concat(chunks))
            },
          }
        },
      }
    },
  }
}

function makeMemoryKv(): AssetKvBackend {
  const map = new Map<string, unknown>()
  return {
    async get<T>(key: string) {
      return map.get(key) as T | undefined
    },
    async set(key: string, value: unknown) {
      map.set(key, value)
    },
    async del(key: string) {
      map.delete(key)
    },
    async keys() {
      return [...map.keys()]
    },
  }
}

describe('Frameiea MCP server & cross-runtime share link compatibility', () => {
  it('mints #share=v1 links from Node zlib that decode identically via browser parseShareHash()', async () => {
    const doc = buildAufDocument({
      title: 'MCP Neon Short · 네온 쇼츠',
      format: 'shorts',
      styleBible: {
        visualStyle: 'Cyberpunk rain neon, 35mm anamorphic',
        negativePrompt: 'blurry, watermark',
        genre: 'Sci-Fi',
        continuityNotes: 'Cobalt rain jacket in every shot',
      },
      cuts: [
        {
          act: 'intro',
          shotSize: 'CU',
          cameraMove: 'Push In',
          durationSec: 2.2,
          action: 'Rain hits the neon visor as 00:10 blinks red.',
          dialogue: '10초 남았다!',
          sfx: 'Beep—',
          caption: '10 SECONDS LEFT',
        },
        {
          act: 'climax',
          shotSize: 'WS',
          cameraMove: 'Tracking',
          durationSec: 3.0,
          action: 'Courier leaps across the wet neon rooftop.',
        },
      ],
    })

    // 1. Must strictly satisfy Frameiea Zod AUF v3 schema
    expect(doc.formatVersion).toBe(3)
    expect(doc.spec).toBe('auf/3.0')
    expect(doc.timing?.fps).toEqual({ num: 30, den: 1 })
    const schemaCheck = parseStoryboardDocument(JSON.stringify(doc))
    expect(schemaCheck.ok).toBe(true)

    // 2. Minted Node #share=v1 URL must decode seamlessly in browser shareLink decoder
    const share = encodeFrameieaShareUrl(doc)
    expect(share.url.startsWith('https://frameiea.com/#share=v1.')).toBe(true)
    expect(share.tooLarge).toBe(false)

    const decoded = await parseShareHash(share.hash)
    expect(decoded).not.toBeNull()
    expect(decoded?.formatVersion).toBe(3)
    expect(decoded?.title).toBe('MCP Neon Short · 네온 쇼츠')
    expect(decoded?.activeFormat).toBe('shorts')
    expect(decoded?.cuts).toHaveLength(2)
    expect(decoded?.cuts[0].narrative.dialogue).toBe('10초 남았다!')
    expect(decoded?.styleBible?.continuityNotes).toBe('Cobalt rain jacket in every shot')
  })

  it('handles MCP JSON-RPC initialize, tools/list, prompts/list, and core AUF v3 tools cleanly', async () => {
    const init = handleJsonRpcRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' })
    expect(init?.result?.serverInfo?.name).toBe('frameiea-mcp')
    expect(init?.result?.serverInfo?.version).toBe('0.4.0')
    expect(init?.result?.capabilities).toEqual({ tools: {}, prompts: {} })

    const initModern = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 101,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    })
    expect(initModern?.result?.protocolVersion).toBe('2025-03-26')

    const list = handleJsonRpcRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    expect(list?.result?.tools.map((t: { name: string }) => t.name)).toEqual([
      'create_storyboard_link',
      'script_to_storyboard_link',
      'compile_ai_prompts',
      'compile_ai_video_manifest',
      'read_storyboard_file',
      'write_storyboard_file',
      'patch_storyboard_cut',
      'attach_cut_media',
      'export_storyboard_format',
      'conform_storyboard_otio',
    ])

    const promptsList = handleJsonRpcRequest({ jsonrpc: '2.0', id: 201, method: 'prompts/list' })
    expect(promptsList?.result?.prompts.map((p: { name: string }) => p.name)).toEqual([
      'plan_ai_video_storyboard',
      'batch_render_ai_video',
      'script_to_webtoon_or_shorts',
    ])

    const promptGet = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 202,
      method: 'prompts/get',
      params: {
        name: 'plan_ai_video_storyboard',
        arguments: { concept: 'Neon rooftop chase', format: 'shorts', engine: 'veo_video' },
      },
    })
    expect(promptGet?.result?.messages?.[0]?.content?.text).toContain('Neon rooftop chase')
    expect(promptGet?.result?.messages?.[0]?.content?.text).toContain('compile_ai_video_manifest')

    const scriptRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'script_to_storyboard_link',
        arguments: {
          title: 'Subway Opening',
          format: 'webtoon',
          script:
            '[EWS] [2.5s] Midnight empty subway platform.\nNarration: I missed the last train.\n\n[CU] Hero looks into the dark tunnel.\nHero: "Train 0?"\nSFX: Rumble—',
        },
      },
    })
    const payload = JSON.parse(scriptRes.result.content[0].text)
    expect(payload.livePreviewAndRemixUrl).toMatch(/^https:\/\/frameiea\.com\/#share=v1\./)
    expect(payload.audit.cutCount).toBe(2)
    expect(payload.aufDocument.formatVersion).toBe(3)
    expect(payload.aufDocument.spec).toBe('auf/3.0')

    const hash = payload.livePreviewAndRemixUrl.slice(payload.livePreviewAndRemixUrl.indexOf('#'))
    const decoded = await parseShareHash(hash)
    expect(decoded?.cuts).toHaveLength(2)
    expect(decoded?.cuts[0].narrative.narration).toBe('I missed the last train.')
    expect(decoded?.cuts[1].narrative.dialogue).toBe('Train 0?')

    const promptRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'compile_ai_prompts',
        arguments: {
          title: 'Neon',
          format: 'shorts',
          target: 'midjourney',
          styleBible: { visualStyle: '35mm noir', negativePrompt: 'watermark' },
          cuts: [{ shotSize: 'CU', action: 'Hero in rain' }],
        },
      },
    })
    expect(promptRes.result.content[0].text).toContain('--ar 9:16 --no watermark --v 6.1')

    // Universal 6-engine MCP compile_ai_prompts
    const hailuoRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 41,
      method: 'tools/call',
      params: {
        name: 'compile_ai_prompts',
        arguments: {
          title: 'Neon',
          format: 'film',
          target: 'hailuo_video',
          mode: 'paste_ready',
          cuts: [{ shotSize: 'CU', cameraMove: 'Push In', action: 'Hero steps into neon rain' }],
        },
      },
    })
    expect(hailuoRes.result.content[0].text).toContain('[Push in]')

    const klingMultiRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 42,
      method: 'tools/call',
      params: {
        name: 'compile_ai_prompts',
        arguments: {
          title: 'Neon',
          format: 'film',
          target: 'kling_video',
          mode: 'multishot',
          cuts: [
            { shotSize: 'WS', durationSec: 3, action: 'Alley establishing shot' },
            { shotSize: 'CU', durationSec: 3, action: 'Hero draws umbrella', dialogue: 'Ready.' },
          ],
        },
      },
    })
    expect(klingMultiRes.result.content[0].text).toContain('KLING 3.0 MULTI-SHOT PASS 1')
    expect(klingMultiRes.result.content[0].text).toContain('Shot 2 [3.0s-6.0s]')

    const soraRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 43,
      method: 'tools/call',
      params: {
        name: 'compile_ai_prompts',
        arguments: {
          title: 'Neon',
          format: 'film',
          target: 'sora_video',
          mode: 'multishot',
          cuts: [
            { shotSize: 'EWS', durationSec: 4, action: 'Pre-dawn rooftop' },
            { shotSize: 'CU', durationSec: 4, action: 'Signal flare ignites' },
          ],
        },
      },
    })
    expect(soraRes.result.content[0].text).toContain('OPENAI SORA MULTI-SHOT PASS 1')
    expect(soraRes.result.content[0].text).toContain('[4.0s] Card 2')

    // export_storyboard_format across OTIO, SRT, Fountain, CapCut, and DiViNa
    const otioExportRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'export_storyboard_format',
        arguments: {
          target: 'otio',
          aufDocument: payload.aufDocument,
        },
      },
    })
    const otioTimeline = JSON.parse(otioExportRes.result.content[0].text)
    expect(otioTimeline.OTIO_SCHEMA).toBe('Timeline.1')
    expect(otioTimeline.tracks.children[0].children).toHaveLength(2)

    const srtRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 51,
      method: 'tools/call',
      params: {
        name: 'export_storyboard_format',
        arguments: {
          target: 'srt',
          aufDocument: payload.aufDocument,
        },
      },
    })
    expect(srtRes.result.content[0].text).toContain('00:00:00,000 --> 00:00:02,500')
    expect(srtRes.result.content[0].text).toContain('I missed the last train.')

    const fountainRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'export_storyboard_format',
        arguments: {
          target: 'fountain',
          aufDocument: payload.aufDocument,
        },
      },
    })
    expect(fountainRes.result.content[0].text).toContain('Title: Subway Opening')
    expect(fountainRes.result.content[0].text).toContain('/* auf:cut=')

    const capcutRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'export_storyboard_format',
        arguments: {
          target: 'capcut',
          aufDocument: payload.aufDocument,
        },
      },
    })
    const capcutDraft = JSON.parse(capcutRes.result.content[0].text)
    expect(capcutDraft.tracks[0].type).toBe('video')
    expect(capcutDraft.tracks[0].segments).toHaveLength(2)

    const divinaRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'export_storyboard_format',
        arguments: {
          target: 'divina',
          aufDocument: payload.aufDocument,
        },
      },
    })
    const divinaManifest = JSON.parse(divinaRes.result.content[0].text)
    expect(divinaManifest.metadata.conformsTo).toBe(
      'https://readium.org/webpub-manifest/profiles/divina',
    )
    expect(divinaManifest.metadata.readingProgression).toBe('ttb')
    expect(divinaManifest.readingOrder).toHaveLength(2)

    // conform_storyboard_otio: reverse clip order & alter first clip duration to 4.0s (96f @ 24fps)
    const editedTimeline = structuredClone(otioTimeline)
    const clips = editedTimeline.tracks.children[0].children
    clips.reverse()
    clips[0].source_range.duration = { OTIO_SCHEMA: 'RationalTime.1', value: 96, rate: 24 }

    const conformRes = handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: {
        name: 'conform_storyboard_otio',
        arguments: {
          aufDocument: payload.aufDocument,
          otioTimeline: editedTimeline,
        },
      },
    })
    const conformedPayload = JSON.parse(conformRes.result.content[0].text)
    expect(conformedPayload.matchedCuts).toBe(2)
    expect(conformedPayload.livePreviewAndRemixUrl).toMatch(/^https:\/\/frameiea\.com\/#share=v1\./)
    expect(conformedPayload.aufDocument.cuts[0].id).toBe(payload.aufDocument.cuts[1].id)
    expect(conformedPayload.aufDocument.cuts[0].direction.durationMs).toBe(4000)
    expect(conformedPayload.aufDocument.cuts[0].narrative.dialogue).toBe('Train 0?')
    expect(conformedPayload.aufDocument.cuts[1].narrative.narration).toBe('I missed the last train.')
  })

  it('executes full closed-loop local folder workflow: write -> read -> patch -> 6-engine manifest -> attach video/image takes -> OTIO conform', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'frameiea-mcp-loop-'))
    const workspaceDir = path.join(tmpRoot, 'neon-board')
    const rendersDir = path.join(tmpRoot, 'renders')
    fs.mkdirSync(rendersDir, { recursive: true })

    try {
      // 1. write_storyboard_file in unpacked folder mode (<dir>/board.auf.json)
      const writeRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 10,
        method: 'tools/call',
        params: {
          name: 'write_storyboard_file',
          arguments: {
            filePath: workspaceDir,
            folderMode: true,
            title: 'Neon Rooftop Loop',
            format: 'shorts',
            styleBible: {
              visualStyle: 'Rain-soaked cyberpunk alley, 35mm anamorphic',
              negativePrompt: 'blurry, text watermark',
              genre: 'Sci-Fi',
              continuityNotes: 'Lead wears cobalt technical jacket',
            },
            characterAnchors: [{ title: 'Minji', summary: 'Short black hair, cobalt technical jacket' }],
            cuts: [
              {
                act: 'intro',
                shotSize: 'CU',
                cameraMove: 'Push In',
                durationSec: 2.4,
                action: 'Rain beads across Minji visor as countdown blinks.',
                dialogue: 'No time left.',
                speaker: 'Minji',
                sfx: 'Electronic beep',
              },
              {
                act: 'climax',
                shotSize: 'WS',
                cameraMove: 'Tracking',
                durationSec: 3.2,
                action: 'Minji sprints across wet neon rooftop and leaps.',
              },
            ],
          },
        },
      })
      const written = JSON.parse(writeRes.result.content[0].text)
      expect(written.isFolderWorkspace).toBe(true)
      expect(written.savedPath).toBe(path.join(workspaceDir, 'board.auf.json'))
      expect(fs.existsSync(written.savedPath)).toBe(true)
      expect(parseStoryboardDocument(fs.readFileSync(written.savedPath, 'utf8')).ok).toBe(true)

      // 2. read_storyboard_file from folder path
      const readRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 11,
        method: 'tools/call',
        params: { name: 'read_storyboard_file', arguments: { filePath: workspaceDir } },
      })
      const readData = JSON.parse(readRes.result.content[0].text)
      expect(readData.summary.title).toBe('Neon Rooftop Loop')
      expect(readData.cuts).toHaveLength(2)
      expect(readData.cuts[0].cutCode).toBe('CUT_001')

      // 3. patch_storyboard_cut (update, append, insert, delete)
      const updateRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 12,
        method: 'tools/call',
        params: {
          name: 'patch_storyboard_cut',
          arguments: {
            filePath: workspaceDir,
            operation: 'update',
            cutNumber: 1,
            patch: { cameraMove: 'Orbit Left', durationSec: 2.0 },
          },
        },
      })
      const updated = JSON.parse(updateRes.result.content[0].text)
      expect(updated.affectedCut.cameraMove).toBe('Orbit Left')
      expect(updated.affectedCut.durationMs).toBe(2000)

      const appendRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 13,
        method: 'tools/call',
        params: {
          name: 'patch_storyboard_cut',
          arguments: {
            filePath: workspaceDir,
            operation: 'append',
            patch: { act: 'climax', shotSize: 'ECU', durationSec: 2.5, action: 'Package lands in drone bay.' },
          },
        },
      })
      expect(JSON.parse(appendRes.result.content[0].text).audit.cutCount).toBe(3)

      const insertRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 14,
        method: 'tools/call',
        params: {
          name: 'patch_storyboard_cut',
          arguments: {
            filePath: workspaceDir,
            operation: 'insert',
            insertAt: 2,
            patch: { act: 'tension', shotSize: 'MS', durationSec: 1.5, action: 'Temporary beat' },
          },
        },
      })
      expect(JSON.parse(insertRes.result.content[0].text).audit.cutCount).toBe(4)

      const deleteRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 15,
        method: 'tools/call',
        params: {
          name: 'patch_storyboard_cut',
          arguments: { filePath: workspaceDir, operation: 'delete', cutNumber: 2 },
        },
      })
      expect(JSON.parse(deleteRes.result.content[0].text).audit.cutCount).toBe(3)

      // 4. compile_ai_video_manifest from filePath across engines + disk export
      const manifestOutPath = path.join(workspaceDir, 'veo-manifest.json')
      const veoManifestRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 16,
        method: 'tools/call',
        params: {
          name: 'compile_ai_video_manifest',
          arguments: { filePath: workspaceDir, engine: 'veo_video', outputPath: manifestOutPath },
        },
      })
      const veoManifest = JSON.parse(veoManifestRes.result.content[0].text)
      expect(veoManifest.spec).toBe('auf-ai-video-pack/1.0')
      expect(veoManifest.engine.id).toBe('veo_video')
      expect(veoManifest.cuts).toHaveLength(3)
      expect(veoManifest.cuts[0].snappedDurationSec).toBe(4)
      expect(veoManifest.cuts[0].keyframes).toEqual({
        startFrame: 'keyframes/CUT_001.png',
        endFrame: 'keyframes/CUT_002.png',
      })
      expect(veoManifest.cuts[0].promptPasteReady).toContain('Audio: Minji says "No time left."')
      expect(veoManifest.cuts[0].promptStructured).toContain('[CUT_001]')
      expect(veoManifest.cuts[1].promptStructured).toContain('[CUT_002]')
      expect(veoManifest.cuts[2].promptStructured).toContain('[CUT_003]')
      expect(veoManifest.cuts[0].negativePrompt).toBe('blurry, text watermark')
      expect(fs.existsSync(manifestOutPath)).toBe(true)

      const runwayManifestRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 17,
        method: 'tools/call',
        params: {
          name: 'compile_ai_video_manifest',
          arguments: { filePath: workspaceDir, engine: 'runway_video' },
        },
      })
      const runwayManifest = JSON.parse(runwayManifestRes.result.content[0].text)
      expect(runwayManifest.cuts[0].negativePrompt).toBeUndefined()
      expect(runwayManifest.compatibility.warnings.join(' ')).toContain('positive-only')
      expect(runwayManifest.compatibility.warnings.join(' ')).toContain('does not synthesize native dialogue')

      const klingManifestRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 18,
        method: 'tools/call',
        params: {
          name: 'compile_ai_video_manifest',
          arguments: { filePath: workspaceDir, engine: 'kling_video' },
        },
      })
      const klingManifest = JSON.parse(klingManifestRes.result.content[0].text)
      expect(klingManifest.multiShotPasses).toHaveLength(1)
      expect(klingManifest.cuts[0].refs[0].engineToken).toBe('@Element1')

      // 5. attach_cut_media: auto-infer cutNumber & engine from filename (`veo3_cut01.mp4`)
      const fakeMp4 = path.join(rendersDir, 'veo3_cut01.mp4')
      fs.writeFileSync(fakeMp4, Buffer.from('00000018667479706d703432', 'hex'))

      const attachVideoRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 19,
        method: 'tools/call',
        params: {
          name: 'attach_cut_media',
          arguments: {
            filePath: workspaceDir,
            mediaPath: fakeMp4,
            promptUsed: veoManifest.cuts[0].promptPasteReady,
            seed: 42,
          },
        },
      })
      const attachedVideo = JSON.parse(attachVideoRes.result.content[0].text)
      expect(attachedVideo.cutNumber).toBe(1)
      expect(attachedVideo.kind).toBe('video')
      expect(attachedVideo.mime).toBe('video/mp4')
      expect(attachedVideo.generator).toBe('Google Veo 3.1')
      expect(attachedVideo.assetUri).toMatch(/^auf-asset:\/\/assets\/[a-f0-9]{32}\.mp4$/)
      expect(fs.existsSync(attachedVideo.assetDiskPath)).toBe(true)

      // Saved board with attached video asset must pass strict AUF v3 Zod schema!
      const boardAfterMediaRaw = fs.readFileSync(path.join(workspaceDir, 'board.auf.json'), 'utf8')
      const boardValidation = parseStoryboardDocument(boardAfterMediaRaw)
      expect(boardValidation.ok).toBe(true)

      // read_storyboard_file confirms attached media on disk
      const readAfterMedia = JSON.parse(
        handleJsonRpcRequest({
          jsonrpc: '2.0',
          id: 20,
          method: 'tools/call',
          params: { name: 'read_storyboard_file', arguments: { filePath: workspaceDir } },
        }).result.content[0].text,
      )
      expect(readAfterMedia.cuts[0].activeVisual.kind).toBe('video')
      expect(readAfterMedia.cuts[0].activeVisual.existsOnDisk).toBe(true)
      expect(readAfterMedia.cuts[0].activeVisual.generator).toBe('Google Veo 3.1')

      // 6. Export OTIO to disk, modify duration, and conform_storyboard_otio in place
      const otioPath = path.join(workspaceDir, 'timeline.otio')
      const exportDiskRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 21,
        method: 'tools/call',
        params: {
          name: 'export_storyboard_format',
          arguments: { filePath: workspaceDir, target: 'otio', outputPath: otioPath },
        },
      })
      expect(JSON.parse(exportDiskRes.result.content[0].text).savedPath).toBe(otioPath)
      const diskOtio = JSON.parse(fs.readFileSync(otioPath, 'utf8'))
      diskOtio.tracks.children[0].children[0].source_range.duration = {
        OTIO_SCHEMA: 'RationalTime.1',
        value: 90,
        rate: 30,
      }
      fs.writeFileSync(otioPath, JSON.stringify(diskOtio, null, 2), 'utf8')

      const conformDiskRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 22,
        method: 'tools/call',
        params: {
          name: 'conform_storyboard_otio',
          arguments: { filePath: workspaceDir, otioFilePath: otioPath, saveToFile: true },
        },
      })
      const conformedDisk = JSON.parse(conformDiskRes.result.content[0].text)
      expect(conformedDisk.matchedCuts).toBe(3)
      expect(conformedDisk.aufDocument.cuts[0].direction.durationMs).toBe(3000)
      // Attached video candidate is preserved losslessly across OTIO conform!
      expect(conformedDisk.aufDocument.cuts[0].visuals.candidates).toHaveLength(1)

      // 7. Missing file & empty-cuts calls return MCP-standard isError result instead of crashing
      const missingRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 23,
        method: 'tools/call',
        params: {
          name: 'read_storyboard_file',
          arguments: { filePath: path.join(tmpRoot, 'does-not-exist.auf.json') },
        },
      })
      expect(missingRes.result.isError).toBe(true)
      expect(missingRes.result.content[0].text).toContain('not found')

      const emptyPromptRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 24,
        method: 'tools/call',
        params: { name: 'compile_ai_prompts', arguments: { target: 'veo_video' } },
      })
      expect(emptyPromptRes.result.isError).toBe(true)
      expect(emptyPromptRes.result.content[0].text).toContain('No cuts found')

      const emptyManifestRes = handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 25,
        method: 'tools/call',
        params: { name: 'compile_ai_video_manifest', arguments: { engine: 'kling_video' } },
      })
      expect(emptyManifestRes.result.isError).toBe(true)
      expect(emptyManifestRes.result.content[0].text).toContain('No cuts found')
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it('interoperates byte-for-byte with Frameiea browser FileSystemWorkspaceAdapter (mp4 + mov + png hydration & Safe LWW conflict detection)', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'frameiea-mcp-browser-sync-'))
    const workspaceDir = path.join(tmpRoot, 'shared-folder')
    const rendersDir = path.join(tmpRoot, 'renders')
    fs.mkdirSync(rendersDir, { recursive: true })

    try {
      // 1. Agent writes a board with per-format override and attaches .mp4, .mov, and .png
      const docWithOverride = buildAufDocument({
        title: '브라우저 동기화 테스트',
        format: 'film',
        cuts: [
          { act: 'intro', shotSize: 'CU', durationSec: 3.0, action: 'Cut 1 Veo MP4', dialogue: '시작하자' },
          { act: 'event', shotSize: 'WS', durationSec: 4.0, action: 'Cut 2 Runway MOV' },
          { act: 'climax', shotSize: 'ECU', durationSec: 2.5, action: 'Cut 3 Keyframe PNG' },
        ],
      })
      docWithOverride.cuts[0].formatOverrides = {
        shorts: { durationMs: 1800, aspectRatio: '9:16' },
      }

      handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 301,
        method: 'tools/call',
        params: {
          name: 'write_storyboard_file',
          arguments: { filePath: workspaceDir, folderMode: true, aufDocument: docWithOverride },
        },
      })

      // Verify format override projection on compile_ai_video_manifest
      const shortsProjected = JSON.parse(
        handleJsonRpcRequest({
          jsonrpc: '2.0',
          id: 302,
          method: 'tools/call',
          params: {
            name: 'compile_ai_video_manifest',
            arguments: { filePath: workspaceDir, engine: 'veo_video', format: 'shorts' },
          },
        }).result.content[0].text,
      )
      expect(shortsProjected.cuts[0].durationMs).toBe(1800)
      expect(shortsProjected.cuts[0].aspectRatio).toBe('9:16')
      expect(shortsProjected.cuts[0].engineAspectRatio).toBe('9:16')

      const mp4Bytes = Buffer.from('00000018667479706d703432deadbeef', 'hex')
      const movBytes = Buffer.from('00000014667479707174202000000000', 'hex')
      const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
      const mp4Path = path.join(rendersDir, 'veo3_cut01.mp4')
      const movPath = path.join(rendersDir, 'runway_cut02.mov')
      const pngPath = path.join(rendersDir, 'cut03_keyframe.png')
      fs.writeFileSync(mp4Path, mp4Bytes)
      fs.writeFileSync(movPath, movBytes)
      fs.writeFileSync(pngPath, pngBytes)

      const a1 = JSON.parse(
        handleJsonRpcRequest({
          jsonrpc: '2.0',
          id: 303,
          method: 'tools/call',
          params: { name: 'attach_cut_media', arguments: { filePath: workspaceDir, mediaPath: mp4Path } },
        }).result.content[0].text,
      )
      const a2 = JSON.parse(
        handleJsonRpcRequest({
          jsonrpc: '2.0',
          id: 304,
          method: 'tools/call',
          params: { name: 'attach_cut_media', arguments: { filePath: workspaceDir, mediaPath: movPath } },
        }).result.content[0].text,
      )
      const a3 = JSON.parse(
        handleJsonRpcRequest({
          jsonrpc: '2.0',
          id: 305,
          method: 'tools/call',
          params: { name: 'attach_cut_media', arguments: { filePath: workspaceDir, mediaPath: pngPath } },
        }).result.content[0].text,
      )

      expect(a1.mime).toBe('video/mp4')
      expect(a2.mime).toBe('video/quicktime')
      expect(a2.generator).toBe('Runway Gen-4.5')
      expect(a3.mime).toBe('image/png')

      // 2. Open the exact same folder with Frameiea's REAL FileSystemWorkspaceAdapter + AssetStore!
      const browserAssets = new IndexedDBAssetStore(makeMemoryKv())
      const adapter = new FileSystemWorkspaceAdapter(makeDiskDirectoryHandle(workspaceDir), browserAssets)
      const opened = await adapter.openOrInitialize(buildAufDocument({ title: 'Fallback', cuts: [] }) as never)
      expect(opened.mode).toBe('opened_existing')
      expect(opened.doc.title).toBe('브라우저 동기화 테스트')
      expect(opened.doc.cuts).toHaveLength(3)

      // All 3 MCP-written content-addressed assets hydrate into browser AssetStore with exact bytes & MIME!
      const blob1 = await browserAssets.getBlob(a1.assetUri)
      const blob2 = await browserAssets.getBlob(a2.assetUri)
      const blob3 = await browserAssets.getBlob(a3.assetUri)
      expect(blob1).not.toBeNull()
      expect(blob2).not.toBeNull()
      expect(blob3).not.toBeNull()
      expect(blob1?.type).toBe('video/mp4')
      expect(blob2?.type).toBe('video/quicktime')
      expect(blob3?.type).toBe('image/png')
      expect(Buffer.from(await blob1!.arrayBuffer()).equals(mp4Bytes)).toBe(true)
      expect(Buffer.from(await blob2!.arrayBuffer()).equals(movBytes)).toBe(true)
      expect(Buffer.from(await blob3!.arrayBuffer()).equals(pngBytes)).toBe(true)

      // 3. Agent patches board externally -> browser Safe LWW detects conflict instead of clobbering agent's edit!
      handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 306,
        method: 'tools/call',
        params: {
          name: 'patch_storyboard_cut',
          arguments: { filePath: workspaceDir, cutNumber: 1, patch: { action: 'Updated by Claude/Antigravity' } },
        },
      })
      const staleBrowserDoc = { ...opened.doc, title: 'Stale Browser Title' }
      const saveResult = await adapter.saveProject(staleBrowserDoc, opened.revision.rev)
      expect(saveResult.status).toBe('conflict_copied')
      if (saveResult.status === 'conflict_copied') {
        expect(saveResult.latestRemoteDoc.cuts[0].narrative.action).toBe('Updated by Claude/Antigravity')
      }
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it('runs mcp/server.mjs over stdio with zero dependencies and validates Claude Code + Antigravity plugin manifests', () => {
    const serverPath = path.join(REPO_ROOT, 'mcp', 'server.mjs')
    const input = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'prompts/list' }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'create_storyboard_link',
          arguments: {
            title: '한글 UTF-8 쇼츠 테스트',
            format: 'shorts',
            cuts: [{ act: 'intro', shotSize: 'CU', durationSec: 2.2, action: '장면 1 네온 빗속' }],
          },
        },
      }),
    ].join('\n') + '\n'

    const proc = spawnSync(process.execPath, [serverPath], {
      input,
      encoding: 'utf8',
      timeout: 10_000,
    })
    expect(proc.status).toBe(0)
    const lines = proc.stdout.trim().split(/\r?\n/).map((line) => JSON.parse(line))
    expect(lines).toHaveLength(4)
    expect(lines[0].result.serverInfo.name).toBe('frameiea-mcp')
    expect(lines[1].result.tools).toHaveLength(10)
    expect(lines[2].result.prompts).toHaveLength(3)
    const utf8Payload = JSON.parse(lines[3].result.content[0].text)
    expect(utf8Payload.aufDocument.title).toBe('한글 UTF-8 쇼츠 테스트')
    expect(utf8Payload.aufDocument.cuts[0].narrative.action).toBe('장면 1 네온 빗속')

    // Verify official Claude Code plugin & marketplace manifests
    const claudePlugin = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, '.claude-plugin', 'plugin.json'), 'utf8'),
    )
    expect(claudePlugin.name).toBe('frameiea')
    expect(claudePlugin.mcpServers.frameiea.args[0]).toBe('${CLAUDE_PLUGIN_ROOT}/mcp/server.mjs')
    expect(fs.existsSync(path.join(REPO_ROOT, claudePlugin.icon))).toBe(true)

    const claudeMarketplace = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'),
    )
    expect(claudeMarketplace.plugins[0].name).toBe('frameiea')
    expect(claudeMarketplace.plugins[0].source).toBe('./')

    // Verify official Antigravity plugin manifest (strictly allowed top-level fields only)
    const allowedAgyFields = new Set([
      'name',
      'displayName',
      'version',
      'description',
      'logo',
      'suggestedPrompts',
      'author',
      'homepage',
      'repository',
      'disabled',
    ])
    const agyPlugin = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, '.antigravity-plugin', 'plugin.json'), 'utf8'),
    )
    for (const key of Object.keys(agyPlugin)) {
      expect(allowedAgyFields.has(key)).toBe(true)
    }
    expect(agyPlugin.name).toBe('frameiea')
    expect(agyPlugin.suggestedPrompts).toHaveLength(3)
    expect(fs.existsSync(path.join(REPO_ROOT, agyPlugin.logo))).toBe(true)

    // Verify Antigravity plugin mcp_config.json & workspace .agents/skills.json
    const agyMcp = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'mcp_config.json'), 'utf8'))
    expect(agyMcp.mcpServers.frameiea.args[0]).toBe('${PLUGIN_ROOT}/mcp/server.mjs')

    const agentsSkills = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, '.agents', 'skills.json'), 'utf8'),
    )
    expect(agentsSkills.entries[0].path).toBe('skills')
    expect(fs.existsSync(path.join(REPO_ROOT, 'skills', 'frameiea-storyboard', 'SKILL.md'))).toBe(true)
    expect(fs.existsSync(path.join(REPO_ROOT, 'skills', 'frameiea-ai-video', 'SKILL.md'))).toBe(true)
    expect(
      fs.existsSync(
        path.join(REPO_ROOT, 'skills', 'frameiea-ai-video', 'references', 'ai-video-engines.md'),
      ),
    ).toBe(true)

    // Verify package.json bin exposes frameiea-mcp
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'))
    expect(pkg.bin['frameiea-mcp']).toBe('./mcp/server.mjs')
  })

  it('captures remote mediaUrl (e.g. Runway MCP expiring signed link) into local assets/ via attach_cut_media and stdio server', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'frameiea-mcp-url-'))
    const workspaceDir = path.join(tmpRoot, 'runway-board')
    const fakeVideoBytes = Buffer.from('00000018667479706d703432000000006d70343269736f6d', 'hex')

    const server = http.createServer((req, res) => {
      if (req.url?.startsWith('/outputs/runway_cut01.mp4')) {
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': String(fakeVideoBytes.length),
        })
        res.end(fakeVideoBytes)
        return
      }
      if (req.url?.startsWith('/outputs/page.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end('<html>not a video</html>')
        return
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not found')
    })

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const addr = server.address()
    if (!addr || typeof addr === 'string') {
      server.close()
      throw new Error('Failed to bind local test HTTP server')
    }
    const baseUrl = `http://127.0.0.1:${addr.port}`

    try {
      // 1. Create unpacked local board
      handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'write_storyboard_file',
          arguments: {
            filePath: workspaceDir,
            folderMode: true,
            title: 'Runway MCP Closed Loop',
            format: 'shorts',
            cuts: [
              { act: 'intro', shotSize: 'CU', cameraMove: 'Push In', durationSec: 2.5, action: 'Courier visor glow' },
              { act: 'climax', shotSize: 'WS', cameraMove: 'Tracking', durationSec: 4.0, action: 'Rooftop leap' },
            ],
          },
        },
      })

      // 2. Capture expiring signed URL directly via handleJsonRpcRequest (async Promise path)
      const signedUrl = `${baseUrl}/outputs/runway_cut01.mp4?X-Amz-Signature=secret-temp-token`
      const attachRes = await handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'attach_cut_media',
          arguments: {
            filePath: workspaceDir,
            mediaUrl: signedUrl,
            engine: 'runway_video',
            promptUsed: 'Close-up push in on neon visor in rain',
            seed: 99,
          },
        },
      })
      const attached = JSON.parse(attachRes.result.content[0].text)
      expect(attached.cutNumber).toBe(1)
      expect(attached.kind).toBe('video')
      expect(attached.mime).toBe('video/mp4')
      expect(attached.generator).toBe('Runway Gen-4.5')
      expect(attached.assetUri).toMatch(/^auf-asset:\/\/assets\/[a-f0-9]{32}\.mp4$/)
      expect(fs.existsSync(attached.assetDiskPath)).toBe(true)
      expect(fs.readFileSync(attached.assetDiskPath).equals(fakeVideoBytes)).toBe(true)
      // Must strip sensitive query parameters from capturedFromUrl
      expect(attached.capturedFromUrl).toBe(`${baseUrl}/outputs/runway_cut01.mp4`)
      expect(attached.capturedFromUrl).not.toContain('secret-temp-token')

      // Board passes strict AUF v3 Zod validation
      const savedBoardRaw = fs.readFileSync(path.join(workspaceDir, 'board.auf.json'), 'utf8')
      expect(parseStoryboardDocument(savedBoardRaw).ok).toBe(true)

      // 3. Rejects non-HTTP(S) protocol, 404, and non-media HTML safely as MCP tool errors
      const badProto = await handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'attach_cut_media',
          arguments: { filePath: workspaceDir, cutNumber: 2, mediaUrl: 'file:///etc/passwd' },
        },
      })
      expect(badProto.result.isError).toBe(true)
      expect(badProto.result.content[0].text).toContain('Only http: and https:')

      const notFound = await handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'attach_cut_media',
          arguments: { filePath: workspaceDir, cutNumber: 2, mediaUrl: `${baseUrl}/outputs/missing.mp4` },
        },
      })
      expect(notFound.result.isError).toBe(true)
      expect(notFound.result.content[0].text).toContain('HTTP 404')

      const htmlResp = await handleJsonRpcRequest({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'attach_cut_media',
          arguments: { filePath: workspaceDir, cutNumber: 2, mediaUrl: `${baseUrl}/outputs/page.html` },
        },
      })
      expect(htmlResp.result.isError).toBe(true)
      expect(htmlResp.result.content[0].text).toContain('unsupported media type')

      // 4. End-to-end stdio mcp/server.mjs awaits async mediaUrl tool calls cleanly
      const serverPath = path.join(REPO_ROOT, 'mcp', 'server.mjs')
      const stdioInput = `${JSON.stringify({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: {
          name: 'attach_cut_media',
          arguments: {
            filePath: workspaceDir,
            cutNumber: 2,
            mediaUrl: signedUrl,
            engine: 'runway_video',
            label: 'Runway Take B',
          },
        },
      })}\n`
      const stdioRun = await new Promise<{ status: number | null; stdout: string; stderr: string }>(
        (resolve, reject) => {
          const child = spawn(process.execPath, [serverPath], { stdio: ['pipe', 'pipe', 'pipe'] })
          let stdout = ''
          let stderr = ''
          child.stdout.setEncoding('utf8')
          child.stderr.setEncoding('utf8')
          child.stdout.on('data', (chunk) => {
            stdout += chunk
          })
          child.stderr.on('data', (chunk) => {
            stderr += chunk
          })
          child.on('error', reject)
          child.on('close', (code) => resolve({ status: code, stdout, stderr }))
          child.stdin.end(stdioInput)
        },
      )
      expect(stdioRun.status, stdioRun.stderr).toBe(0)
      const stdioRes = JSON.parse(stdioRun.stdout.trim())
      expect(stdioRes.id).toBe(6)
      const stdioPayload = JSON.parse(stdioRes.result.content[0].text)
      expect(stdioPayload.cutNumber).toBe(2)
      expect(stdioPayload.kind).toBe('video')
      expect(stdioPayload.totalCandidatesOnCut).toBe(1)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })
})
