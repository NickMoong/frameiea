import { useEffect, useRef, type CSSProperties } from 'react'
import { Film } from 'lucide-react'
import { useAssetUrl } from '@/hooks/useAssetUrl'
import type { CutFocalPoint, CutVisualCandidate } from '@/types/storyboard'

interface CutVisualMediaProps {
  visual: CutVisualCandidate
  alt?: string
  className?: string
  /** Optional AUF v3 per-format focal point override (`[0, 1]` x/y). */
  focalPoint?: CutFocalPoint
  /** Optional AUF v3 per-format crop zoom override (`>= 1`). */
  cropZoom?: number
  /** In Animatic or A/B Compare playback, synchronize video playback state, speed, audio & restart. */
  playback?: {
    playing: boolean
    speed?: number
    muted?: boolean
    restartKey?: string | number
  }
  /** Compact mode (thumbnails, board cards, canvas nodes): hover-play muted loop. */
  previewMode?: 'hover' | 'controls' | 'static'
  showBadge?: boolean
}

export function CutVisualMedia({
  visual,
  alt = '',
  className = 'h-full w-full object-cover',
  focalPoint,
  cropZoom,
  playback,
  previewMode = 'hover',
  showBadge = true,
}: CutVisualMediaProps) {
  const resolvedUrl = useAssetUrl(visual.url)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const fx = focalPoint ? Math.max(0, Math.min(1, focalPoint.x)) * 100 : 50
  const fy = focalPoint ? Math.max(0, Math.min(1, focalPoint.y)) * 100 : 50
  const zoom = typeof cropZoom === 'number' && Number.isFinite(cropZoom) ? Math.max(1, cropZoom) : 1
  const mediaStyle: CSSProperties | undefined =
    focalPoint || zoom > 1
      ? {
          objectPosition: `${fx.toFixed(1)}% ${fy.toFixed(1)}%`,
          ...(zoom > 1
            ? {
                transform: `scale(${zoom})`,
                transformOrigin: `${fx.toFixed(1)}% ${fy.toFixed(1)}%`,
              }
            : {}),
        }
      : undefined

  useEffect(() => {
    const el = videoRef.current
    if (!el || !playback || !resolvedUrl) return
    if (playback.restartKey !== undefined) {
      try {
        el.currentTime = 0
      } catch {
        // Ignore seek errors before metadata is loaded
      }
    }
  }, [playback?.restartKey, resolvedUrl])

  useEffect(() => {
    const el = videoRef.current
    if (!el || !playback || !resolvedUrl) return
    el.playbackRate = playback.speed ?? 1
    el.muted = Boolean(playback.muted)
    if (playback.playing) {
      void el.play().catch(() => {
        el.muted = true
        void el.play().catch(() => {})
      })
    } else {
      el.pause()
    }
  }, [playback?.muted, playback?.playing, playback?.speed, playback?.restartKey, resolvedUrl])

  if (!resolvedUrl) return null

  if (visual.kind !== 'video') {
    return <img src={resolvedUrl} alt={alt} style={mediaStyle} className={className} />
  }

  const handleMouseEnter = () => {
    if (previewMode !== 'hover' || playback) return
    const el = videoRef.current
    if (el) {
      el.muted = true
      void el.play().catch(() => {})
    }
  }

  const handleMouseLeave = () => {
    if (previewMode !== 'hover' || playback) return
    const el = videoRef.current
    if (el) {
      el.pause()
      el.currentTime = 0
    }
  }

  return (
    <div
      className="relative h-full w-full"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <video
        ref={videoRef}
        src={resolvedUrl}
        style={mediaStyle}
        className={className}
        playsInline
        loop
        muted={playback ? (playback.muted ?? false) : true}
        controls={previewMode === 'controls' && !playback}
        preload="metadata"
      />
      {showBadge && !playback && (
        <span className="no-print pointer-events-none absolute bottom-1.5 left-1.5 z-10 inline-flex items-center gap-1 rounded bg-zinc-950/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-white">
          <Film className="h-2.5 w-2.5" />
          <span>{visual.label || 'VIDEO'}</span>
        </span>
      )}
    </div>
  )
}
