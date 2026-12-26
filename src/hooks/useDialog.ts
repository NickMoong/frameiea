import { useEffect, useRef, useState } from 'react'
import { isImeKey } from '@/core/keyboard'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

/** Open dialogs, topmost last. Only the topmost one reacts to Escape and Tab. */
const openDialogs: symbol[] = []
const returnTargets = new WeakMap<Element, Element[]>()

export function hasOpenDialog(): boolean {
  return openDialogs.length > 0
}

/** What to focus once the dialog closes, including the opener of a dialog this one replaces. */
function findReturnTargets(): Element[] {
  const opener = document.activeElement
  if (!opener || opener === document.body) return []
  const host = opener.closest('[role="dialog"], [role="alertdialog"]')
  return [opener, ...((host && returnTargets.get(host)) ?? [])]
}

function keepTabInside(e: KeyboardEvent, panel: HTMLElement) {
  const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getClientRects().length > 0,
  )
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement
  if (!first || !last) {
    e.preventDefault()
    return
  }
  const isOutside = !panel.contains(active)
  if (e.shiftKey && (active === first || active === panel || isOutside)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && (active === last || isOutside)) {
    e.preventDefault()
    first.focus()
  }
}

/**
 * Modal behaviour for the element the returned ref is put on: focus moves in, stays in and goes
 * back afterwards, and Escape closes the topmost dialog.
 */
export function useDialog(onClose: () => void) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [returnTo] = useState(findReturnTargets)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const id = Symbol('dialog')
    openDialogs.push(id)
    returnTargets.set(panel, returnTo)
    if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true })

    const onKeyDown = (e: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== id || isImeKey(e)) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        onCloseRef.current()
      } else if (e.key === 'Tab') {
        keepTabInside(e, panel)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      openDialogs.splice(openDialogs.indexOf(id), 1)
      if (panel.isConnected) return // StrictMode re-runs effects without closing the dialog
      const active = document.activeElement
      if (active && active !== document.body && !panel.contains(active)) return
      const target = returnTo.find((el) => el.isConnected)
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    }
  }, [returnTo])

  return panelRef
}
