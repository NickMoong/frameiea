/** The MCP server must split scripts exactly as the app does, and keep the scenes usable. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { importFountainToStoryboard } from '@/core/adapters/fountain'
import { formatCutForExternalTool } from '@/core/handoff'
import { parseStoryboardDocument } from '@/core/schema'
import { parseScript } from '@/core/scriptImport'
import { sceneLocation } from '@/core/scriptSplit'
import { parseShareHash } from '@/core/shareLink'
import { shotSizeOptions } from '@/core/shotSize'
import type { StoryboardDocument } from '@/types/storyboard'
// @ts-expect-error ESM JS module imported directly for cross-runtime compatibility verification
import { handleJsonRpcRequest } from '../../mcp/lib.mjs'
import { MCP_SCRIPT_SPLIT_PATH, renderMcpScriptSplit } from '../../scripts/mcpScriptSplit'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frameiea-mcp-script-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

async function callText(name: string, args: Record<string, unknown>): Promise<string> {
  const res = await handleJsonRpcRequest({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  expect(res.result.isError, JSON.stringify(res)).toBeFalsy()
  return res.result.content[0].text
}
const callJson = async (name: string, args: Record<string, unknown>) => JSON.parse(await callText(name, args))
const board = async (script: string, args = {}): Promise<StoryboardDocument> =>
  (await callJson('script_to_storyboard_link', { script, format: 'film', ...args })).aufDocument

const SCREENPLAY = `S#1. 골목 / 밤
비가 내린다.
민수: 미안해, 늦었어.
지연: 왜 이제 와?
효과음: 천둥

S#2. 카페 / 낮
커피가 식는다.
민수(N): 그날은 이미 늦어 있었다.`

const SAMPLES = [
  SCREENPLAY,
  '비가 내리는 골목. 민수는 우산도 없이 뛰었다. "왜 이제 와?" 그녀가 물었다. 멀리서 천둥이 울렸다.',
  'INT. ALLEY - NIGHT\n\nRain falls.\n\nMINSU\n(panting)\nSorry I\'m late.\n\nCUT TO:\n\nEXT. CAFE - DAY\n\nThey sit.',
  '[WS] [2.5 s] 골목.\n민수: "미안해"\n\n[MCU] 지연이 돌아본다.\n자막: 3년 전',
  '1컷\n비 내리는 골목\n\n민수: 미안해\n\n2컷\n번개',
]

describe('script splitting in the MCP server', () => {
  it('uses the same code as the app (run `npm run mcp:generate` after changing scriptSplit.ts)', () => {
    const committed = fs.readFileSync(MCP_SCRIPT_SPLIT_PATH, 'utf-8').replace(/\r\n/g, '\n')
    expect(committed).toBe(renderMcpScriptSplit())
  })

  it('makes the same cuts and scenes as the app', async () => {
    for (const script of SAMPLES) {
      for (const subdivide of [true, false]) {
        const app = parseScript(script, { subdivide })
        const mcp = await board(script, { subdivide })
        const text = (cuts: StoryboardDocument['cuts']) =>
          cuts.map(({ narrative: { act: _act, ...rest }, direction }) => ({ ...rest, transition: direction.transition }))
        expect(text(mcp.cuts), script).toEqual(text(app.cuts))
        expect((mcp.scenes ?? []).map((s) => [s.heading, s.cutIds.length]), script).toEqual(
          app.scenes.map((s) => [s.heading, s.cutIds.length]),
        )
      }
    }
  })

  it('keeps shot tags and durations, and varies the shots a script leaves open', async () => {
    const tagged = await board(SAMPLES[3])
    expect(tagged.cuts.map((c) => c.direction.shotSize)).toEqual(['WS', 'MCU'])
    expect(tagged.cuts[0].direction.durationMs).toBe(2500)
    expect((await board(SCREENPLAY)).cuts.map((c) => c.direction.shotSize)).toEqual(['CU', 'WS', 'MS'])
  })

  it('links each cut to its scene in a valid board, also through the share link', async () => {
    const { livePreviewAndRemixUrl: url, aufDocument } = await callJson('script_to_storyboard_link', { script: SCREENPLAY })
    const shared = await parseShareHash(url.slice(url.indexOf('#')))
    const parsed = parseStoryboardDocument(JSON.stringify(aufDocument))
    for (const doc of [parsed.ok ? parsed.doc : null, shared]) {
      expect(doc?.scenes?.map((s) => s.heading)).toEqual(['S#1. 골목 / 밤', 'S#2. 카페 / 낮'])
      for (const scene of doc!.scenes!) {
        expect(doc!.cuts.filter((c) => c.sceneId === scene.id).map((c) => c.id)).toEqual(scene.cutIds)
      }
    }
  })
})

describe('scene places in prompts and exports', () => {
  it('reads the place from a heading, and nothing from a bare number or chapter', () => {
    const cases: Array<[string, string]> = [
      ['S#1. 골목 / 밤', '골목 / 밤'],
      ['#2. 카페 / 낮', '카페 / 낮'],
      ['장면 3: 옥상', '옥상'],
      ['제3화 — S#1. 골목 / 밤', '골목 / 밤'],
      ['INT. ALLEY - NIGHT', 'INT. ALLEY - NIGHT'],
      ['EXT. CAFE — DAY', 'EXT. CAFE — DAY'],
      ['씬 1', ''],
      ['SCENE 1', ''],
      ['シーン 1', ''],
      ['제3화', ''],
      ['', ''],
    ]
    for (const [heading, place] of cases) expect(sceneLocation(heading), heading).toBe(place)
  })

  it('puts the place into the prompt of every cut, in the app and in the MCP server', async () => {
    const doc = await board(SCREENPLAY)
    for (const target of ['veo_video', 'kling_video', 'midjourney', 'generic'] as const) {
      const prompts = await callText('compile_ai_prompts', { aufDocument: doc, target })
      expect(prompts.split('골목 / 밤').length - 1, target).toBeGreaterThanOrEqual(2)
      expect(prompts, target).toContain('카페 / 낮 — 커피가 식는다.')
      expect(formatCutForExternalTool(doc.cuts[0], 0, target, { scenes: doc.scenes })).toContain('골목 / 밤 — 비가 내린다.')
    }
  })

  it("leaves a cut's own brief alone, and a board without scenes unchanged", async () => {
    const doc = await board(SCREENPLAY)
    const brief = { ...doc.cuts[0], externalBrief: 'Only this.' }
    expect(formatCutForExternalTool(brief, 0, 'generic', { scenes: doc.scenes })).not.toContain('골목')
    expect(formatCutForExternalTool(doc.cuts[0], 0, 'generic', {})).toContain('비가 내린다.')
  })

  it('writes, reads, edits and exports a script with its scenes', async () => {
    const filePath = path.join(tmp, 'board.auf.json')
    await callJson('write_storyboard_file', { filePath, script: SCREENPLAY, format: 'film' })
    const read = await callJson('read_storyboard_file', { filePath })
    expect(read.cuts.map((c: { scene?: string }) => c.scene)).toEqual(['S#1. 골목 / 밤', 'S#1. 골목 / 밤', 'S#2. 카페 / 낮'])

    const fountain = await callText('export_storyboard_format', { filePath, target: 'fountain' })
    expect(fountain.match(/^\.S#\d.*$/gm)).toEqual(['.S#1. 골목 / 밤', '.S#2. 카페 / 낮'])
    const back = importFountainToStoryboard(fountain)
    expect(back.ok && back.doc.scenes?.map((s) => s.cutIds.length)).toEqual([2, 1])
    const fdx = await callText('export_storyboard_format', { filePath, target: 'fdx' })
    expect(fdx.match(/Scene Heading/g)).toHaveLength(2)

    await callJson('patch_storyboard_cut', { filePath, operation: 'delete', cutNumber: 1 })
    const saved = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StoryboardDocument
    expect(saved.scenes?.flatMap((s) => s.cutIds)).toEqual(saved.cuts.map((c) => c.id))
  })

  it('exports a board without scenes under one default heading, as before', async () => {
    const doc = await board('비가 내린다.\n\n천둥이 울린다.')
    expect(doc.scenes).toBeUndefined()
    const fountain = await callText('export_storyboard_format', { aufDocument: doc, target: 'fountain' })
    expect(fountain.match(/INT\. SCENE 1 - CONTINUOUS/g)).toHaveLength(1)
  })
})

it('offers a shot size that is set but not in the usual list', () => {
  expect(shotSizeOptions('MCU')).toEqual(['MCU', 'EWS', 'WS', 'MS', 'CU', 'ECU'])
  expect(shotSizeOptions('CU')).toEqual(shotSizeOptions())
})
