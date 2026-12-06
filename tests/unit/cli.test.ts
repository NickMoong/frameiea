import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'
import { afterAll, describe, expect, it } from 'vitest'
import { runAufCli } from '../../cli/auf-cli'
import { createEmptyCut, createEmptyStoryboard, serializeStoryboardDocument } from '@/core/auf'

describe('`auf` Middleware CLI (cli/auf-cli.ts)', () => {
  const tempDirs: string[] = []

  afterAll(async () => {
    for (const dir of tempDirs) {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  async function makeTempDir() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'frameiea-auf-cli-'))
    tempDirs.push(dir)
    return dir
  }

  function makeIo() {
    const out: string[] = []
    const err: string[] = []
    return {
      out,
      err,
      io: {
        stdout: (m: string) => out.push(m),
        stderr: (m: string) => err.push(m),
      },
    }
  }

  it('lists adapters, validates AUF v3 files, converts across OTIO/Fountain/FDX/Canvas/PSD/ORA/AUFZ, and conforms timing', async () => {
    const dir = await makeTempDir()
    const doc = createEmptyStoryboard('cli_proj', {
      title: 'CLI Middleware Demo',
      preset: 'standard',
      fps: 24,
      defaultAspectRatio: '16:9',
      activeFormat: 'film',
    })
    doc.cuts = [
      createEmptyCut(0, {
        id: 'cut_a',
        direction: { shotSize: 'WS', durationMs: 2500 },
        narrative: { act: 'intro', action: 'Opening rooftop rain.', dialogue: 'Begin.' },
      }),
      createEmptyCut(1, {
        id: 'cut_b',
        direction: { shotSize: 'CU', durationMs: 2000 },
        narrative: { act: 'climax', action: 'Shutter rises.', dialogue: 'Now!' },
      }),
    ]

    const aufPath = path.join(dir, 'demo.auf.json')
    await fs.writeFile(aufPath, serializeStoryboardDocument(doc, { pretty: true }), 'utf-8')

    // 1. adapters (all 11 registered adapters)
    const adaptersIo = makeIo()
    expect(await runAufCli(['adapters'], adaptersIo.io)).toBe(0)
    const adaptersList = JSON.parse(adaptersIo.out.join('\n')) as Array<{ id: string }>
    expect(adaptersList).toHaveLength(11)
    expect(adaptersList.map((a) => a.id)).toEqual(
      expect.arrayContaining([
        'otio',
        'psd',
        'openraster',
        'fountain',
        'fdx',
        'json-canvas',
        'comfyui',
        'capcut',
        'storyboarder',
        'divina',
        'csv-conform',
      ]),
    )

    // 2. validate
    const valIo = makeIo()
    expect(await runAufCli(['validate', aufPath], valIo.io)).toBe(0)
    expect(JSON.parse(valIo.out.join('\n')).valid).toBe(true)

    // 3. convert across all Phase 1-3 targets
    const targets: Array<[string, string]> = [
      ['otio', path.join(dir, 'out.otio')],
      ['fountain', path.join(dir, 'out.fountain')],
      ['fdx', path.join(dir, 'out.fdx')],
      ['canvas', path.join(dir, 'out.canvas')],
      ['psd', path.join(dir, 'out.psd')],
      ['ora', path.join(dir, 'out.ora')],
      ['aufz', path.join(dir, 'out.aufz')],
      ['comfy', path.join(dir, 'out.comfy.json')],
      ['capcut', path.join(dir, 'draft_content.json')],
      ['capcutzip', path.join(dir, 'capcut-draft.zip')],
      ['storyboarder', path.join(dir, 'out.storyboarder')],
      ['divina', path.join(dir, 'out.divina')],
      ['csv', path.join(dir, 'out.csv')],
      ['veo', path.join(dir, 'out.veo.txt')],
      ['kling', path.join(dir, 'out.kling.txt')],
      ['seedance', path.join(dir, 'out.seedance.txt')],
      ['hailuo', path.join(dir, 'out.hailuo.txt')],
      ['runway', path.join(dir, 'out.runway.txt')],
      ['sora', path.join(dir, 'out.sora.txt')],
    ]

    for (const [to, outPath] of targets) {
      const convIo = makeIo()
      const code = await runAufCli(['convert', aufPath, '--to', to, '-o', outPath], convIo.io)
      expect(code, `convert --to ${to} failed: ${convIo.err.join('\n')}`).toBe(0)
      const stat = await fs.stat(outPath)
      expect(stat.size).toBeGreaterThan(20)
    }

    // 3b. Verify AI Video CLI --mode multishot & --mode manifest
    const klingMultiOut = path.join(dir, 'kling-multi.txt')
    const klingMultiIo = makeIo()
    expect(
      await runAufCli(['convert', aufPath, '--to', 'kling', '--mode', 'multishot', '-o', klingMultiOut], klingMultiIo.io),
    ).toBe(0)
    expect(await fs.readFile(klingMultiOut, 'utf-8')).toContain('KLING 3.0 MULTI-SHOT PASS 1')

    const soraManifestOut = path.join(dir, 'sora-manifest.json')
    const soraManifestIo = makeIo()
    expect(
      await runAufCli(['convert', aufPath, '--to', 'sora', '--mode', 'manifest', '-o', soraManifestOut], soraManifestIo.io),
    ).toBe(0)
    const soraManifest = JSON.parse(await fs.readFile(soraManifestOut, 'utf-8'))
    expect(soraManifest.spec).toBe('auf-ai-video-pack/1.0')
    expect(soraManifest.engine.id).toBe('sora_video')
    expect(soraManifest.cuts).toHaveLength(2)

    // 4. inspect generated PSD via CLI
    const psdInspectIo = makeIo()
    expect(await runAufCli(['inspect', path.join(dir, 'out.psd')], psdInspectIo.io)).toBe(0)
    const psdInfo = JSON.parse(psdInspectIo.out.join('\n'))
    expect(psdInfo.sourceKind).toBe('psd')
    expect(psdInfo.topLevelNames).toContain('CUT_001 [WS]')

    // 5. conform edited OTIO via CLI
    const otioRaw = JSON.parse(await fs.readFile(path.join(dir, 'out.otio'), 'utf-8'))
    otioRaw.tracks.children[0].children.reverse()
    const editedOtioPath = path.join(dir, 'edited.otio')
    await fs.writeFile(editedOtioPath, JSON.stringify(otioRaw, null, 2), 'utf-8')

    const conformedOut = path.join(dir, 'conformed.auf.json')
    const conformIo = makeIo()
    expect(await runAufCli(['conform', aufPath, editedOtioPath, '-o', conformedOut], conformIo.io)).toBe(0)
    const conformedJson = JSON.parse(await fs.readFile(conformedOut, 'utf-8'))
    expect(conformedJson.cuts.map((c: { id: string }) => c.id)).toEqual(['cut_b', 'cut_a'])

    // 6. inspect generated .storyboarder via CLI
    const sbInspectIo = makeIo()
    expect(await runAufCli(['inspect', path.join(dir, 'out.storyboarder')], sbInspectIo.io)).toBe(0)
    const sbInfo = JSON.parse(sbInspectIo.out.join('\n'))
    expect(sbInfo.sourceKind).toBe('storyboarder')
    expect(sbInfo.cutCount).toBe(2)

    // 7. conform edited CSV by CutID via CLI
    const csvRaw = await fs.readFile(path.join(dir, 'out.csv'), 'utf-8')
    const editedCsvPath = path.join(dir, 'edited.csv')
    await fs.writeFile(
      editedCsvPath,
      csvRaw.replace('"Begin."', '"Localized Korean Line"').replace('"2.5"', '"3.8"'),
      'utf-8',
    )
    const csvConformedOut = path.join(dir, 'conformed-csv.auf.json')
    const csvConformIo = makeIo()
    expect(
      await runAufCli(['conform', aufPath, editedCsvPath, '-o', csvConformedOut], csvConformIo.io),
    ).toBe(0)
    const csvConformed = JSON.parse(await fs.readFile(csvConformedOut, 'utf-8'))
    expect(csvConformed.cuts[0].narrative.dialogue).toBe('Localized Korean Line')
    expect(csvConformed.cuts[0].direction.durationMs).toBe(3800)
  })

  it('auto-hydrates local workspace assets/ when converting board.auf.json to aufz, capcutzip, and divina', async () => {
    const dir = await makeTempDir()
    const assetsDir = path.join(dir, 'assets')
    await fs.mkdir(assetsDir, { recursive: true })
    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])
    await fs.writeFile(path.join(assetsDir, 'sample_frame.jpg'), fakeJpg)

    const doc = createEmptyStoryboard('ws_proj', {
      title: 'Workspace Asset Hydration Demo',
      preset: 'webtoon',
      fps: 24,
      defaultAspectRatio: 'webtoon',
      activeFormat: 'webtoon',
    })
    doc.cuts = [
      createEmptyCut(0, {
        id: 'cut_ws_1',
        direction: { shotSize: 'EWS', durationMs: 2500 },
        narrative: { act: 'intro', action: 'Rainy overpass.', dialogue: 'Open?' },
        visuals: {
          candidates: [
            {
              id: 'vis_ws_1',
              kind: 'image',
              url: 'auf-asset://assets/sample_frame.jpg',
              source: 'upload',
              createdAt: 1000,
            },
          ],
          activeCandidateId: 'vis_ws_1',
          overlays: [],
        },
      }),
    ]

    const boardPath = path.join(dir, 'board.auf.json')
    await fs.writeFile(boardPath, serializeStoryboardDocument(doc, { pretty: true }), 'utf-8')

    // 1. aufz bundles the hydrated JPEG into assets/
    const aufzOut = path.join(dir, 'out.aufz')
    const aufzIo = makeIo()
    expect(await runAufCli(['convert', boardPath, '--to', 'aufz', '-o', aufzOut], aufzIo.io)).toBe(0)
    const aufzZip = await JSZip.loadAsync(await fs.readFile(aufzOut))
    expect(Object.keys(aufzZip.files).some((k) => k.startsWith('assets/') && k.endsWith('.jpg'))).toBe(true)

    // 2. capcutzip bundles Resources/local/CUT_001.jpg matching draft_content.json
    const capcutOut = path.join(dir, 'out_capcut.zip')
    const capcutIo = makeIo()
    expect(await runAufCli(['convert', boardPath, '--to', 'capcutzip', '-o', capcutOut], capcutIo.io)).toBe(0)
    const capcutZip = await JSZip.loadAsync(await fs.readFile(capcutOut))
    expect(capcutZip.file('Resources/local/CUT_001.jpg')).not.toBeNull()
    const capcutDraft = JSON.parse(await capcutZip.file('draft_content.json')!.async('string'))
    expect(capcutDraft.materials.videos[0].path).toBe('Resources/local/CUT_001.jpg')

    // 3. divina bundles images/CUT_001.jpg matching manifest.json
    const divinaOut = path.join(dir, 'out.divina')
    const divinaIo = makeIo()
    expect(await runAufCli(['convert', boardPath, '--to', 'divina', '-o', divinaOut], divinaIo.io)).toBe(0)
    const divinaZip = await JSZip.loadAsync(await fs.readFile(divinaOut))
    expect(divinaZip.file('images/CUT_001.jpg')).not.toBeNull()
    const divinaManifest = JSON.parse(await divinaZip.file('manifest.json')!.async('string'))
    expect(divinaManifest.readingOrder[0].href).toBe('images/CUT_001.jpg')
    expect(divinaManifest.readingOrder[0].type).toBe('image/jpeg')
  })
})
