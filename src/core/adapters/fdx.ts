/**
 * Final Draft XML (`.fdx`) Bidirectional Adapter for AUF v3.
 *
 * Pure zero-dependency XML emitter & parser (no DOMParser required) so it runs identically
 * in browsers, Node tests, and CLI pipelines. Compatible with Final Draft 11/12/13,
 * Fade In, WriterDuet, Highland, and Arc Studio.
 */
import type {
  AdapterExportResult,
  AdapterFormatDescriptor,
  AdapterImportResult,
} from '@/core/adapters/types'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId, reindexCuts } from '@/core/schema'
import type { AufScene, StoryboardCut, StoryboardDocument } from '@/types/storyboard'

export const FDX_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'fdx',
  name: 'Final Draft XML (.fdx)',
  extensions: ['.fdx'],
  supportsImport: true,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['Final Draft', 'Fade In', 'WriterDuet', 'Highland 2', 'Beat'],
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function unescapeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
}

function fdxParagraph(type: string, text: string, extraAttrs = ''): string {
  const attrs = extraAttrs ? ` ${extraAttrs}` : ''
  return `    <Paragraph Type="${escapeXml(type)}"${attrs}>\n      <Text>${escapeXml(text)}</Text>\n    </Paragraph>`
}

export function exportStoryboardToFdx(doc: StoryboardDocument): AdapterExportResult<string> {
  const paragraphs: string[] = []
  const sceneById = new Map<string, AufScene>()
  for (const sc of doc.scenes ?? []) {
    sceneById.set(sc.id, sc)
  }

  let activeSceneId: string | undefined
  let sceneCounter = 1

  doc.cuts.forEach((cut, idx) => {
    if (cut.sceneId && cut.sceneId !== activeSceneId) {
      activeSceneId = cut.sceneId
      const sc = sceneById.get(cut.sceneId)
      if (sc?.heading) {
        paragraphs.push(
          fdxParagraph('Scene Heading', sc.heading.toUpperCase(), `Number="${sceneCounter}"`),
        )
        sceneCounter += 1
      }
    } else if (idx === 0 && !cut.sceneId) {
      paragraphs.push(fdxParagraph('Scene Heading', 'INT. SCENE 1 - CONTINUOUS', 'Number="1"'))
    }

    const shotLabel = [cut.direction.shotSize, cut.direction.cameraAngle, cut.direction.cameraMove]
      .filter(Boolean)
      .join(' - ')
    if (shotLabel) {
      paragraphs.push(fdxParagraph('Shot', `${shotLabel.toUpperCase()} [CUT ${String(idx + 1).padStart(2, '0')}]`))
    }

    if (cut.narrative.action.trim()) {
      paragraphs.push(fdxParagraph('Action', cut.narrative.action.trim()))
    }

    if (cut.narrative.narration.trim()) {
      paragraphs.push(fdxParagraph('Character', 'NARRATOR (V.O.)'))
      paragraphs.push(fdxParagraph('Dialogue', cut.narrative.narration.trim()))
    }

    const cleanDial = stripOuterDialogueQuotes(cut.narrative.dialogue)
    if (cleanDial) {
      const speaker = (cut.narrative.speaker?.trim() || 'CHARACTER').toUpperCase()
      paragraphs.push(fdxParagraph('Character', speaker))
      paragraphs.push(fdxParagraph('Dialogue', cleanDial))
    }

    if (cut.narrative.sfx.trim()) {
      paragraphs.push(fdxParagraph('Action', `SFX: ${cut.narrative.sfx.trim()}`))
    }

    if (cut.direction.transition && cut.direction.transition.toLowerCase() !== 'cut') {
      paragraphs.push(fdxParagraph('Transition', `${cut.direction.transition.toUpperCase()}:`))
    }
  })

  const styleNote = doc.styleBible?.visualStyle
    ? `\n      <Paragraph Alignment="Center" FirstIndent="0.00" Leading="Regular" LeftIndent="1.00" RightIndent="7.50" SpaceBefore="24" Spacing="1"><Text>Style Bible: ${escapeXml(doc.styleBible.visualStyle)}</Text></Paragraph>`
    : ''

  const xml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="5">',
    '  <Content>',
    ...paragraphs,
    '  </Content>',
    '  <TitlePage>',
    '    <Content>',
    `      <Paragraph Alignment="Center" FirstIndent="0.00" Leading="Regular" LeftIndent="1.00" RightIndent="7.50" SpaceBefore="240" Spacing="1"><Text Style="Bold">${escapeXml(doc.title || 'Untitled Storyboard')}</Text></Paragraph>${styleNote}`,
    '    </Content>',
    '  </TitlePage>',
    '</FinalDraft>',
    '',
  ].join('\n')

  return {
    ok: true,
    output: xml,
    mimeType: 'application/xml;charset=utf-8',
    suggestedExtension: '.fdx',
    report: {
      adapterId: 'fdx',
      targetLabel: FDX_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'title',
        'scenes (Scene Heading)',
        'direction.shotSize/camera (Shot)',
        'narrative.action',
        'narrative.dialogue & speaker',
        'narrative.narration (V.O.)',
        'direction.transition',
      ],
      approximatedFields: ['narrative.sfx (formatted as Action line)'],
      droppedFields: ['visuals (images, sketches, overlays)', 'direction.durationMs'],
      diagnostics: [],
    },
  }
}

export function importFdxToStoryboard(rawXml: string): AdapterImportResult {
  if (!rawXml || !/<FinalDraft\b/i.test(rawXml)) {
    return { ok: false, reason: 'Invalid .fdx file: missing <FinalDraft> root element.' }
  }

  // Extract TitlePage title if available
  let title = 'Imported Final Draft Script'
  const titlePageMatch = rawXml.match(/<TitlePage\b[^>]*>([\s\S]*?)<\/TitlePage>/i)
  if (titlePageMatch) {
    const firstText = titlePageMatch[1].match(/<Text\b[^>]*>([\s\S]*?)<\/Text>/i)
    if (firstText?.[1]) {
      const cleaned = unescapeXml(firstText[1]).trim()
      if (cleaned) title = cleaned
    }
  }

  // Extract main <Content> before <TitlePage>
  const bodyXml = rawXml.replace(/<TitlePage\b[\s\S]*?<\/TitlePage>/gi, '')
  const contentMatch = bodyXml.match(/<Content\b[^>]*>([\s\S]*?)<\/Content>/i)
  if (!contentMatch) {
    return { ok: false, reason: 'Invalid .fdx file: missing <Content> block.' }
  }

  const paraRegex = /<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph>/gi
  const textRegex = /<Text\b[^>]*>([\s\S]*?)<\/Text>/gi

  const scenes: AufScene[] = []
  const cuts: StoryboardCut[] = []
  let activeScene: AufScene | undefined
  let pendingShotSize: string | undefined
  let pendingSpeaker: string | undefined
  let pendingIsVo = false
  const cutState: { current: StoryboardCut | null } = { current: null }

  const pushCurrentCut = () => {
    const active = cutState.current
    if (!active) return
    const hasText =
      active.narrative.action.trim() ||
      active.narrative.dialogue.trim() ||
      active.narrative.narration.trim() ||
      active.narrative.sfx.trim()
    if (hasText) {
      if (active.narrative.dialogue.trim()) {
        active.visuals.overlays.push({
          id: makeStoryboardId('ov'),
          type: 'speech_bubble',
          x: 50,
          y: 22,
          text: active.narrative.dialogue.trim(),
        })
      }
      if (active.narrative.narration.trim()) {
        active.visuals.overlays.push({
          id: makeStoryboardId('ov'),
          type: 'narration_box',
          x: 50,
          y: 80,
          text: active.narrative.narration.trim(),
        })
      }
      cuts.push(active)
      if (activeScene) activeScene.cutIds.push(active.id)
    }
    cutState.current = null
  }

  const ensureCut = (): StoryboardCut => {
    if (!cutState.current) {
      cutState.current = createEmptyCut(cuts.length, {
        ...(activeScene ? { sceneId: activeScene.id } : {}),
        direction: {
          shotSize: pendingShotSize || 'MS',
        },
      })
      pendingShotSize = undefined
    }
    return cutState.current
  }

  let m: RegExpExecArray | null
  while ((m = paraRegex.exec(contentMatch[1])) !== null) {
    const attrs = m[1]
    const inner = m[2]
    const typeMatch = attrs.match(/\bType="([^"]+)"/i)
    const pType = (typeMatch?.[1] ?? 'Action').trim()

    const textParts: string[] = []
    let tm: RegExpExecArray | null
    textRegex.lastIndex = 0
    while ((tm = textRegex.exec(inner)) !== null) {
      textParts.push(unescapeXml(tm[1]))
    }
    const text = textParts.join('').trim()
    if (!text) continue

    if (pType === 'Scene Heading') {
      pushCurrentCut()
      activeScene = {
        id: makeStoryboardId('scn'),
        heading: text,
        cutIds: [],
      }
      scenes.push(activeScene)
      continue
    }

    if (pType === 'Shot') {
      pushCurrentCut()
      const token = text.split(/[\s\-\[]+/)[0]?.trim()
      pendingShotSize = token || 'MS'
      continue
    }

    if (pType === 'Character') {
      pendingIsVo = /\(V\.?O\.?\)|NARRATOR/i.test(text)
      pendingSpeaker = text.replace(/\s*\([^)]+\)\s*/g, '').trim()
      continue
    }

    if (pType === 'Parenthetical') {
      if (/V\.?O\.?/i.test(text)) pendingIsVo = true
      continue
    }

    if (pType === 'Dialogue') {
      const cut = ensureCut()
      if (pendingIsVo) {
        cut.narrative.narration = [cut.narrative.narration, text].filter(Boolean).join('\n')
      } else {
        if (pendingSpeaker && !cut.narrative.speaker) cut.narrative.speaker = pendingSpeaker
        cut.narrative.dialogue = [cut.narrative.dialogue, text].filter(Boolean).join('\n')
      }
      continue
    }

    if (pType === 'Transition') {
      const cut = ensureCut()
      cut.direction.transition = text.replace(/:$/, '').trim()
      pushCurrentCut()
      continue
    }

    // Action / General
    const sfxMatch = text.match(/^SFX\s*:\s*(.+)$/i)
    if (sfxMatch) {
      const cut = ensureCut()
      cut.narrative.sfx = [cut.narrative.sfx, sfxMatch[1].trim()].filter(Boolean).join(' ')
      continue
    }

    if (
      cutState.current &&
      (cutState.current.narrative.dialogue.trim() || cutState.current.narrative.narration.trim())
    ) {
      pushCurrentCut()
    }
    const cut = ensureCut()
    cut.narrative.action = [cut.narrative.action, text].filter(Boolean).join(' ')
  }

  pushCurrentCut()

  if (cuts.length === 0) {
    return { ok: false, reason: 'No dialogue or action paragraphs found in .fdx script.' }
  }

  const doc = createEmptyStoryboard('fdx-import', {
    title,
    preset: 'standard',
    defaultAspectRatio: '16:9',
    activeFormat: 'film',
    ...(scenes.filter((s) => s.cutIds.length > 0).length > 0
      ? { scenes: scenes.filter((s) => s.cutIds.length > 0) }
      : {}),
  })

  return {
    ok: true,
    doc: {
      ...doc,
      cuts: reindexCuts(cuts),
      updatedAt: Date.now(),
    },
    report: {
      adapterId: 'fdx',
      targetLabel: FDX_ADAPTER_DESCRIPTOR.name,
      direction: 'import',
      losslessFields: ['title', 'scenes', 'action', 'dialogue & speaker', 'narration', 'shot'],
      approximatedFields: ['dialogue/narration -> default overlays'],
      droppedFields: ['Final Draft page locking, revisions & smart-type dictionaries'],
      diagnostics: [],
    },
  }
}
