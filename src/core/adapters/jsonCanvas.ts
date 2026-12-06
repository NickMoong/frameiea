/**
 * Obsidian JSON Canvas 1.0 (`.canvas`) Bidirectional Adapter for AUF v3.
 *
 * Implements the open MIT JSON Canvas 1.0 specification (`jsoncanvas.org`):
 * - Export: Generates spatial beat cards (Markdown `text` nodes), Act color codes (`1`–`6`),
 *   optional Style Bible header card, and sequential directional `edges`.
 * - Import: Performs graph-aware reading-order traversal (following directed `edges`, falling
 *   back to top-to-bottom / left-to-right spatial order) while preserving the exact original
 *   coordinates inside `doc.views.canvas` (`jsoncanvas/1.0`).
 *
 * Zero DOM dependencies — 100% pure TypeScript.
 */
import type {
  AdapterExportResult,
  AdapterFormatDescriptor,
  AdapterImportResult,
} from '@/core/adapters/types'
import { stripOuterDialogueQuotes } from '@/core/dialogue'
import { inferFormatFromDoc, projectStoryForFormat } from '@/core/formats'
import { createEmptyCut, createEmptyStoryboard, makeStoryboardId, reindexCuts } from '@/core/schema'
import type {
  AufCanvasEdge,
  AufCanvasNode,
  FrameieaFormatId,
  StoryboardAct,
  StoryboardCut,
  StoryboardDocument,
} from '@/types/storyboard'

export const JSON_CANVAS_ADAPTER_DESCRIPTOR: AdapterFormatDescriptor = {
  id: 'json-canvas',
  name: 'Obsidian JSON Canvas (.canvas)',
  extensions: ['.canvas'],
  supportsImport: true,
  supportsExport: true,
  supportsConform: false,
  compatibleApps: ['Obsidian', 'Kinopio', 'Heptabase', 'JSON Canvas Ecosystem'],
}

export interface JsonCanvasNode {
  id: string
  type: 'text' | 'file' | 'link' | 'group'
  x: number
  y: number
  width: number
  height: number
  color?: string
  text?: string
  file?: string
  url?: string
  label?: string
}

export interface JsonCanvasEdge {
  id: string
  fromNode: string
  fromSide?: 'top' | 'right' | 'bottom' | 'left'
  toNode: string
  toSide?: 'top' | 'right' | 'bottom' | 'left'
  color?: string
  label?: string
}

export interface JsonCanvasDocument {
  nodes: JsonCanvasNode[]
  edges: JsonCanvasEdge[]
}

const ACT_TO_CANVAS_COLOR: Record<StoryboardAct, string> = {
  intro: '4', // green
  event: '5', // cyan
  tension: '3', // yellow/orange
  climax: '1', // red
}

const CANVAS_COLOR_TO_ACT: Record<string, StoryboardAct> = {
  '4': 'intro',
  '5': 'event',
  '6': 'event',
  '3': 'tension',
  '2': 'tension',
  '1': 'climax',
}

const AUF_HTML_META_RE = /<!--\s*auf:([^>]+?)-->/i

export interface ExportJsonCanvasOptions {
  formatId?: FrameieaFormatId
  canvasPositions?: Record<string, { x: number; y: number }>
}

export function exportStoryboardToJsonCanvas(
  doc: StoryboardDocument,
  opts: ExportJsonCanvasOptions = {},
): AdapterExportResult<JsonCanvasDocument> {
  const formatId = opts.formatId ?? inferFormatFromDoc(doc)
  const projection = projectStoryForFormat(doc, formatId)

  const nodes: JsonCanvasNode[] = []
  const edges: JsonCanvasEdge[] = []

  // Optional Style Bible & Story Meta card at top-left
  const hasStyleHeader = Boolean(
    doc.title ||
      doc.styleBible?.visualStyle ||
      doc.styleBible?.genre ||
      (doc.characterAnchors && doc.characterAnchors.length > 0),
  )
  if (hasStyleHeader) {
    const headerLines = [`# ${doc.title || 'Frameiea Storyboard'}`]
    headerLines.push(`*Format*: \`${formatId}\` · \`${projection.meta.targetAspectRatio}\` · \`${doc.fps}fps\``)
    if (doc.styleBible?.visualStyle) {
      headerLines.push(`**Style Bible**: ${doc.styleBible.visualStyle}`)
    }
    if (doc.styleBible?.genre) {
      headerLines.push(`**Genre**: ${doc.styleBible.genre}`)
    }
    if (doc.characterAnchors?.length) {
      headerLines.push(
        `**Characters**: ${doc.characterAnchors.map((c) => (c.summary ? `${c.title} (${c.summary})` : c.title)).join(', ')}`,
      )
    }
    nodes.push({
      id: `meta_${doc.id}`,
      type: 'text',
      x: 40,
      y: -220,
      width: 460,
      height: 170,
      color: '6',
      text: headerLines.join('\n\n'),
    })
  }

  const savedViewNodes = new Map<string, AufCanvasNode>()
  for (const n of doc.views?.canvas?.nodes ?? []) {
    if (n.cutId) savedViewNodes.set(n.cutId, n)
  }

  const cols = 3
  const cardW = 320
  const cardH = 240
  const gapX = 80
  const gapY = 80

  doc.cuts.forEach((cut, idx) => {
    const view = projection.cuts[idx]
    const durMs = view?.effectiveDurationMs ?? cut.direction.durationMs ?? projection.meta.defaultDurationMs
    const customPos = opts.canvasPositions?.[cut.id]
    const savedNode = savedViewNodes.get(cut.id)

    const x = Math.round(customPos?.x ?? savedNode?.x ?? 40 + (idx % cols) * (cardW + gapX))
    const y = Math.round(
      customPos?.y ?? savedNode?.y ?? 40 + Math.floor(idx / cols) * (cardH + gapY),
    )

    const code = `CUT ${String(idx + 1).padStart(2, '0')}`
    const shot = cut.direction.shotSize || 'MS'
    const actBadge = cut.narrative.act ? ` · ${cut.narrative.act.toUpperCase()}` : ''
    const durSec = (durMs / 1000).toFixed(1)

    const mdLines = [`### ${code} (${shot}${actBadge} · ${durSec}s)`]
    if (cut.narrative.action.trim()) mdLines.push(cut.narrative.action.trim())
    const cleanDial = stripOuterDialogueQuotes(cut.narrative.dialogue)
    if (cleanDial) {
      const spk = cut.narrative.speaker?.trim()
      mdLines.push(spk ? `> **${spk}**: "${cleanDial}"` : `> "${cleanDial}"`)
    }
    if (cut.narrative.narration.trim()) {
      mdLines.push(`*Narration*: ${cut.narrative.narration.trim()}`)
    }
    if (cut.narrative.sfx.trim()) {
      mdLines.push(`**SFX**: ${cut.narrative.sfx.trim()}`)
    }
    mdLines.push(
      `<!-- auf:cut=${cut.id} shot=${shot} dur=${durMs}${cut.narrative.act ? ` act=${cut.narrative.act}` : ''} -->`,
    )

    nodes.push({
      id: cut.id,
      type: 'text',
      x,
      y,
      width: savedNode?.width ?? cardW,
      height: savedNode?.height ?? cardH,
      ...(cut.narrative.act ? { color: ACT_TO_CANVAS_COLOR[cut.narrative.act] } : {}),
      text: mdLines.join('\n\n'),
    })

    if (idx > 0) {
      const prev = doc.cuts[idx - 1]
      edges.push({
        id: `edge_${prev.id}_${cut.id}`,
        fromNode: prev.id,
        fromSide: 'right',
        toNode: cut.id,
        toSide: 'left',
      })
    }
  })

  return {
    ok: true,
    output: { nodes, edges },
    mimeType: 'application/json;charset=utf-8',
    suggestedExtension: '.canvas',
    report: {
      adapterId: 'json-canvas',
      targetLabel: JSON_CANVAS_ADAPTER_DESCRIPTOR.name,
      direction: 'export',
      losslessFields: [
        'cuts.id & order (nodes + edges)',
        'narrative (action, dialogue, narration, sfx)',
        'canvasPositions (x, y coordinates)',
        'narrative.act (JSON Canvas preset colors)',
      ],
      approximatedFields: ['styleBible (rendered as metadata text card)'],
      droppedFields: ['visuals.candidates (inline base64 images)', 'visuals.sketch', 'visuals.overlays'],
      diagnostics: [],
    },
  }
}

export function serializeJsonCanvas(canvas: JsonCanvasDocument, pretty = true): string {
  return pretty ? JSON.stringify(canvas, null, 2) : JSON.stringify(canvas)
}

function orderCanvasNodes(nodes: JsonCanvasNode[], edges: JsonCanvasEdge[]): JsonCanvasNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const outgoing = new Map<string, string[]>()
  const inDegree = new Map<string, number>()

  for (const n of nodes) {
    outgoing.set(n.id, [])
    inDegree.set(n.id, 0)
  }

  for (const e of edges) {
    if (!byId.has(e.fromNode) || !byId.has(e.toNode) || e.fromNode === e.toNode) continue
    outgoing.get(e.fromNode)!.push(e.toNode)
    inDegree.set(e.toNode, (inDegree.get(e.toNode) ?? 0) + 1)
  }

  const spatialSort = (a: JsonCanvasNode, b: JsonCanvasNode) => {
    const rowDiff = Math.floor(a.y / 120) - Math.floor(b.y / 120)
    if (rowDiff !== 0) return rowDiff
    return a.x - b.x
  }

  const visited = new Set<string>()
  const ordered: JsonCanvasNode[] = []

  // Traverse connected chains starting from inDegree === 0 roots in reading order
  const roots = nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0).sort(spatialSort)
  const queue = [...roots]

  while (queue.length > 0) {
    const curr = queue.shift()!
    if (visited.has(curr.id)) continue
    visited.add(curr.id)
    ordered.push(curr)

    const nextIds = (outgoing.get(curr.id) ?? [])
      .map((id) => byId.get(id)!)
      .filter((n) => !visited.has(n.id))
      .sort(spatialSort)
    for (const nxt of nextIds) {
      queue.unshift(nxt)
    }
  }

  // Append any cyclic/remaining nodes in spatial reading order
  const remaining = nodes.filter((n) => !visited.has(n.id)).sort(spatialSort)
  return [...ordered, ...remaining]
}

export function importJsonCanvasToStoryboard(rawJson: string): AdapterImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? `Invalid .canvas JSON: ${err.message}` : 'Invalid .canvas JSON',
    }
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as JsonCanvasDocument).nodes)) {
    return { ok: false, reason: 'Invalid JSON Canvas 1.0 file: missing "nodes" array.' }
  }

  const canvas = parsed as JsonCanvasDocument
  const rawNodes = canvas.nodes.filter((n) => n && typeof n === 'object' && typeof n.id === 'string')
  const rawEdges = Array.isArray(canvas.edges) ? canvas.edges : []

  let title = 'Imported JSON Canvas'
  let visualStyle: string | undefined

  const storyNodes: JsonCanvasNode[] = []
  for (const node of rawNodes) {
    if (node.type === 'group') continue
    if (node.id.startsWith('meta_') && node.type === 'text' && node.text) {
      const h1 = node.text.match(/^#\s+(.+)$/m)
      if (h1?.[1]) title = h1[1].trim()
      const sb = node.text.match(/\*\*Style Bible\*\*:\s*(.+)$/m)
      if (sb?.[1]) visualStyle = sb[1].trim()
      continue
    }
    storyNodes.push(node)
  }

  if (storyNodes.length === 0) {
    return { ok: false, reason: 'No story nodes found in JSON Canvas file.' }
  }

  const orderedNodes = orderCanvasNodes(storyNodes, rawEdges)
  const viewNodes: AufCanvasNode[] = []
  const viewEdges: AufCanvasEdge[] = rawEdges
    .filter((e) => e && typeof e.fromNode === 'string' && typeof e.toNode === 'string')
    .map((e, idx) => ({
      id: e.id || `edge_${idx + 1}`,
      fromNode: e.fromNode,
      toNode: e.toNode,
      ...(e.label ? { label: e.label } : {}),
      ...(e.color ? { color: e.color } : {}),
    }))

  const cuts: StoryboardCut[] = orderedNodes.map((node, idx) => {
    const rawText =
      node.type === 'text'
        ? (node.text ?? '')
        : node.type === 'file'
          ? node.file ?? ''
          : node.url ?? ''

    let cutId = node.id
    let shotSize = 'MS'
    let durationMs: number | undefined
    let act: StoryboardAct | undefined = node.color ? CANVAS_COLOR_TO_ACT[node.color] : undefined

    const metaMatch = rawText.match(AUF_HTML_META_RE)
    if (metaMatch) {
      for (const token of metaMatch[1].trim().split(/\s+/)) {
        const eq = token.indexOf('=')
        if (eq <= 0) continue
        const k = token.slice(0, eq).toLowerCase()
        const v = token.slice(eq + 1)
        if (k === 'cut' && v) cutId = v
        else if (k === 'shot' && v) shotSize = v
        else if (k === 'dur') {
          const ms = Number.parseInt(v, 10)
          if (Number.isFinite(ms) && ms >= 0) durationMs = ms
        } else if (
          k === 'act' &&
          (v === 'intro' || v === 'event' || v === 'tension' || v === 'climax')
        ) {
          act = v
        }
      }
    }

    const cleanedLines = rawText
      .replace(AUF_HTML_META_RE, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !/^#{1,6}\s+CUT\s+\d+/i.test(l))

    const actionLines: string[] = []
    let dialogue = ''
    let speaker: string | undefined
    let narration = ''
    let sfx = ''

    for (const line of cleanedLines) {
      const quoteMatch = line.match(/^>\s*(?:\*\*([^*]+)\*\*\s*:\s*)?["“]?(.+?)["”]?$/)
      if (quoteMatch) {
        if (quoteMatch[1]) speaker = quoteMatch[1].trim()
        dialogue = [dialogue, quoteMatch[2].trim()].filter(Boolean).join('\n')
        continue
      }
      const narMatch = line.match(/^\*?Narration\*?\s*:\s*(.+)$/i)
      if (narMatch) {
        narration = [narration, narMatch[1].trim()].filter(Boolean).join('\n')
        continue
      }
      const sfxMatch = line.match(/^\*\*SFX\*\*\s*:\s*(.+)$/i)
      if (sfxMatch) {
        sfx = [sfx, sfxMatch[1].trim()].filter(Boolean).join(' ')
        continue
      }
      actionLines.push(line)
    }

    const overlays = []
    if (dialogue) {
      overlays.push({
        id: makeStoryboardId('ov'),
        type: 'speech_bubble' as const,
        x: 50,
        y: 22,
        text: dialogue,
      })
    }

    viewNodes.push({
      id: node.id,
      type: 'cut',
      cutId,
      x: node.x,
      y: node.y,
      ...(node.width ? { width: node.width } : {}),
      ...(node.height ? { height: node.height } : {}),
      ...(node.color ? { color: node.color } : {}),
    })

    return createEmptyCut(idx, {
      id: cutId,
      externalIds: { jsonCanvasNodeId: node.id },
      narrative: {
        ...(act ? { act } : {}),
        action: actionLines.join(' '),
        dialogue,
        narration,
        sfx,
        caption: '',
        ...(speaker ? { speaker } : {}),
      },
      direction: {
        shotSize,
        ...(durationMs !== undefined ? { durationMs } : {}),
      },
      visuals: {
        candidates: [],
        overlays,
      },
    })
  })

  const doc = createEmptyStoryboard('canvas-import', {
    title,
    preset: 'standard',
    defaultAspectRatio: '16:9',
    activeFormat: 'film',
    ...(visualStyle ? { styleBible: { visualStyle } } : {}),
    views: {
      canvas: {
        schema: 'jsoncanvas/1.0',
        nodes: viewNodes,
        edges: viewEdges,
      },
    },
  })

  return {
    ok: true,
    doc: {
      ...doc,
      extensionsUsed: ['auf_canvas_view'],
      cuts: reindexCuts(cuts),
      updatedAt: Date.now(),
    },
    report: {
      adapterId: 'json-canvas',
      targetLabel: JSON_CANVAS_ADAPTER_DESCRIPTOR.name,
      direction: 'import',
      losslessFields: ['nodes -> cuts (graph + spatial order)', 'views.canvas coordinates & edges'],
      approximatedFields: ['node colors -> narrative.act'],
      droppedFields: ['embedded vault markdown links'],
      diagnostics: [],
    },
  }
}
