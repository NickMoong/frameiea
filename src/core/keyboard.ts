type KeyLike = Pick<KeyboardEvent, 'key' | 'code'>

/**
 * The key a shortcut should be matched against. Falls back to the physical key when the active
 * layout types a non-Latin letter, so `C` still works while a Korean or Japanese input is on.
 */
export function shortcutKey({ key, code }: KeyLike): string {
  const isLatin = key.length === 1 && key.charCodeAt(0) < 128
  const isNamedKey = key.length > 1 && key !== 'Process' && key !== 'Unidentified'
  if (isLatin || isNamedKey) return key.toLowerCase()
  const physical = /^(?:Key|Digit)([A-Z0-9])$/.exec(code)
  return physical ? physical[1].toLowerCase() : key.toLowerCase()
}

/** True while an IME is still composing: Enter or Escape then belongs to the IME, not to us. */
export function isImeKey(e: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
  return e.isComposing || e.keyCode === 229
}

let navigatesByKeyboard = false

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Tab') navigatesByKeyboard = true
    },
    true,
  )
  window.addEventListener('pointerdown', () => (navigatesByKeyboard = false), true)
}

/**
 * Whether Space should press the focused control instead of acting as a studio shortcut. A control
 * that merely kept focus after a mouse click does not count, so Space still pans or plays there.
 */
export function spaceBelongsToControl(target: EventTarget | null): boolean {
  if (!navigatesByKeyboard) return false
  const el = target as HTMLElement | null
  return Boolean(el?.closest?.('button, a[href], input, select, summary, [role="button"]'))
}

/** Moves focus through the buttons of an open menu, its trigger included, with the arrow keys. */
export function moveFocusWithArrows(
  e: Pick<KeyboardEvent, 'key' | 'preventDefault'> & { currentTarget: HTMLElement },
): void {
  const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  if (step === 0) return
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')]
  const current = items.indexOf(document.activeElement as HTMLElement)
  e.preventDefault()
  items[(current + step + items.length) % items.length]?.focus()
}
