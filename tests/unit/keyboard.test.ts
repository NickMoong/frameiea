import { describe, expect, it } from 'vitest'
import { isImeKey, shortcutKey } from '@/core/keyboard'

describe('shortcutKey', () => {
  it('uses the typed letter on Latin layouts, wherever its key sits', () => {
    expect(shortcutKey({ key: 'c', code: 'KeyC' })).toBe('c')
    expect(shortcutKey({ key: 'Z', code: 'KeyZ' })).toBe('z')
    // AZERTY: the key labelled A sits where QWERTY has Q.
    expect(shortcutKey({ key: 'a', code: 'KeyQ' })).toBe('a')
  })

  it('falls back to the physical key while a Korean or Japanese input is on', () => {
    expect(shortcutKey({ key: 'ㅊ', code: 'KeyC' })).toBe('c')
    expect(shortcutKey({ key: 'Process', code: 'KeyV' })).toBe('v')
    expect(shortcutKey({ key: '１', code: 'Digit1' })).toBe('1')
  })

  it('keeps symbols and named keys', () => {
    expect(shortcutKey({ key: '?', code: 'Slash' })).toBe('?')
    expect(shortcutKey({ key: 'Escape', code: 'Escape' })).toBe('escape')
    expect(shortcutKey({ key: 'Enter', code: 'NumpadEnter' })).toBe('enter')
  })
})

describe('isImeKey', () => {
  it('recognises keys that still belong to a composition', () => {
    expect(isImeKey({ isComposing: true, keyCode: 13 })).toBe(true)
    expect(isImeKey({ isComposing: false, keyCode: 229 })).toBe(true)
    expect(isImeKey({ isComposing: false, keyCode: 13 })).toBe(false)
  })
})
