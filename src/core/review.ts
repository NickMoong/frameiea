/**
 * Pure AUF v3 Asynchronous Pin Comments & Hybrid Privacy Mode Operations.
 *
 * Stored in `doc.extras.reviewComments` and `doc.extras.privacyMode` so review
 * threads travel losslessly across `.auf.json`, `.aufz`, Cloud Sync, and guest links
 * without altering or breaking the canonical AUF v3 schema.
 */
import { makeStoryboardId } from '@/core/schema'
import type { StoryboardDocument } from '@/types/storyboard'

export type BoardPrivacyMode = 'e2ee_private' | 'collab_review'

export interface ReviewPinReply {
  id: string
  author: string
  text: string
  createdAt: number
}

export interface ReviewPinComment {
  id: string
  cutId: string
  /** Normalized 0..100 percentage coordinates on the cut frame. */
  x: number
  y: number
  author: string
  text: string
  createdAt: number
  resolved: boolean
  resolvedAt?: number
  replies: ReviewPinReply[]
}

function clampPct(v: number): number {
  if (!Number.isFinite(v)) return 50
  return Math.max(4, Math.min(96, Math.round(v * 10) / 10))
}

export function getBoardPrivacyMode(doc: StoryboardDocument): BoardPrivacyMode {
  const raw = doc.extras?.privacyMode
  return raw === 'collab_review' ? 'collab_review' : 'e2ee_private'
}

export function opSetBoardPrivacyMode(
  doc: StoryboardDocument,
  mode: BoardPrivacyMode,
): StoryboardDocument {
  return {
    ...doc,
    extras: {
      ...(doc.extras ?? {}),
      privacyMode: mode,
    },
    updatedAt: Date.now(),
  }
}

export function getReviewComments(doc: StoryboardDocument): ReviewPinComment[] {
  const raw = doc.extras?.reviewComments
  if (!Array.isArray(raw)) return []
  const out: ReviewPinComment[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.cutId !== 'string' || typeof r.text !== 'string') {
      continue
    }
    const replies: ReviewPinReply[] = Array.isArray(r.replies)
      ? r.replies
          .filter(
            (rep): rep is Record<string, unknown> =>
              Boolean(rep && typeof rep === 'object'),
          )
          .map((rep, idx) => ({
            id: typeof rep.id === 'string' ? rep.id : `rep_${idx}`,
            author: typeof rep.author === 'string' && rep.author.trim() ? rep.author.trim() : 'Guest',
            text: typeof rep.text === 'string' ? rep.text : '',
            createdAt: typeof rep.createdAt === 'number' ? rep.createdAt : Date.now(),
          }))
          .filter((rep) => rep.text.trim().length > 0)
      : []
    out.push({
      id: r.id,
      cutId: r.cutId,
      x: clampPct(typeof r.x === 'number' ? r.x : 50),
      y: clampPct(typeof r.y === 'number' ? r.y : 50),
      author: typeof r.author === 'string' && r.author.trim() ? r.author.trim() : 'Reviewer',
      text: r.text,
      createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
      resolved: Boolean(r.resolved),
      ...(typeof r.resolvedAt === 'number' ? { resolvedAt: r.resolvedAt } : {}),
      replies,
    })
  }
  return out
}

function writeReviewComments(
  doc: StoryboardDocument,
  comments: ReviewPinComment[],
): StoryboardDocument {
  const nextExtras = { ...(doc.extras ?? {}) }
  if (comments.length > 0) {
    nextExtras.reviewComments = comments
  } else {
    delete nextExtras.reviewComments
  }
  return {
    ...doc,
    extras: Object.keys(nextExtras).length > 0 ? nextExtras : undefined,
    updatedAt: Date.now(),
  }
}

export function opAddReviewComment(
  doc: StoryboardDocument,
  params: {
    cutId: string
    x: number
    y: number
    author: string
    text: string
  },
): { doc: StoryboardDocument; commentId: string } {
  const trimmedText = params.text.trim()
  if (!trimmedText) {
    return { doc, commentId: '' }
  }
  const commentId = makeStoryboardId('pin')
  const existing = getReviewComments(doc)
  const nextComment: ReviewPinComment = {
    id: commentId,
    cutId: params.cutId,
    x: clampPct(params.x),
    y: clampPct(params.y),
    author: params.author.trim() || 'Guest Reviewer',
    text: trimmedText,
    createdAt: Date.now(),
    resolved: false,
    replies: [],
  }
  return {
    doc: writeReviewComments(doc, [...existing, nextComment]),
    commentId,
  }
}

export function opReplyReviewComment(
  doc: StoryboardDocument,
  commentId: string,
  author: string,
  text: string,
): StoryboardDocument {
  const trimmed = text.trim()
  if (!trimmed) return doc
  const existing = getReviewComments(doc)
  const next = existing.map((c) => {
    if (c.id !== commentId) return c
    return {
      ...c,
      replies: [
        ...c.replies,
        {
          id: makeStoryboardId('rep'),
          author: author.trim() || 'Guest Reviewer',
          text: trimmed,
          createdAt: Date.now(),
        },
      ],
    }
  })
  return writeReviewComments(doc, next)
}

export function opToggleResolveReviewComment(
  doc: StoryboardDocument,
  commentId: string,
): StoryboardDocument {
  const existing = getReviewComments(doc)
  const next = existing.map((c) => {
    if (c.id !== commentId) return c
    const resolved = !c.resolved
    return {
      ...c,
      resolved,
      resolvedAt: resolved ? Date.now() : undefined,
    }
  })
  return writeReviewComments(doc, next)
}

export function opRemoveReviewComment(
  doc: StoryboardDocument,
  commentId: string,
): StoryboardDocument {
  const existing = getReviewComments(doc)
  return writeReviewComments(
    doc,
    existing.filter((c) => c.id !== commentId),
  )
}
