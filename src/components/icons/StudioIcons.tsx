import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

/**
 * Custom 1.5px-stroke domain icons for Frameiea's Director's Desk toolbar.
 * Designed on a crisp 20x20 grid with consistent rounded caps and viewfinder geometry.
 */

export function CutFrameIcon({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}>
      <rect x="2.75" y="4" width="14.5" height="12" rx="2" />
      <path d="M10 7.25v5.5M7.25 10h5.5" />
    </svg>
  )
}

export function FramingStampIcon({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}>
      <path d="M3 6.5V4.5A1.5 1.5 0 0 1 4.5 3h2M17 6.5V4.5A1.5 1.5 0 0 0 15.5 3h-2M3 13.5v2A1.5 1.5 0 0 0 4.5 17h2M17 13.5v2a1.5 1.5 0 0 1-1.5 1.5h-2" />
      <circle cx="10" cy="8.25" r="2.1" />
      <path d="M6.5 14.5c.7-1.7 2-2.5 3.5-2.5s2.8.8 3.5 2.5" />
    </svg>
  )
}

export function SketchNibIcon({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}>
      <path d="M13.8 3.2a2 2 0 0 1 2.83 2.83l-8.2 8.2-3.93 1.1 1.1-3.93 8.2-8.2Z" />
      <path d="M11.6 5.4l2.83 2.83" />
    </svg>
  )
}

export function SpeechBubbleIcon({ className = 'h-4 w-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}>
      <path d="M4.5 4.25h11a1.75 1.75 0 0 1 1.75 1.75v6.5a1.75 1.75 0 0 1-1.75 1.75H8.6l-3.6 2.5v-2.5h-.5A1.75 1.75 0 0 1 2.75 12.5V6A1.75 1.75 0 0 1 4.5 4.25Z" />
      <path d="M6.75 8.25h6.5M6.75 10.75h4" />
    </svg>
  )
}

export function FocusLinesIcon({ className = 'h-3.5 w-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className={className} aria-hidden="true" {...props}>
      <path d="M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3M4.7 4.7l2.2 2.2M13.1 13.1l2.2 2.2M15.3 4.7l-2.2 2.2M6.9 13.1l-2.2 2.2" />
    </svg>
  )
}
