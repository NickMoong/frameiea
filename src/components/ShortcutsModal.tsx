import { useEffect } from 'react'
import { ExternalLink, Keyboard, X } from 'lucide-react'
import type { MessageKey } from '@/i18n'
import { useT } from '@/i18n/useT'

interface ShortcutsModalProps {
  open: boolean
  onClose: () => void
}

const GROUPS: { titleKey: MessageKey; items: { keys: string; labelKey: MessageKey }[] }[] = [
  {
    titleKey: 'shortcuts.group.nav',
    items: [
      { keys: 'Ctrl/Cmd + K', labelKey: 'shortcuts.cmdK' },
      { keys: '1 / 2 / 3', labelKey: 'shortcuts.modes' },
      { keys: 'J / K', labelKey: 'shortcuts.jk' },
      { keys: 'Space', labelKey: 'shortcuts.space' },
      { keys: '[ / ]', labelKey: 'shortcuts.brackets' },
      { keys: '?', labelKey: 'shortcuts.help' },
    ],
  },
  {
    titleKey: 'shortcuts.group.edit',
    items: [
      { keys: 'V / H', labelKey: 'shortcuts.vh' },
      { keys: 'C', labelKey: 'shortcuts.c' },
      { keys: 'F', labelKey: 'shortcuts.f' },
      { keys: 'B / T', labelKey: 'shortcuts.bt' },
      { keys: 'E / Enter', labelKey: 'shortcuts.enterE' },
      { keys: 'Ctrl/Cmd + Z', labelKey: 'shortcuts.undo' },
      { keys: 'Ctrl/Cmd + Shift + Z', labelKey: 'shortcuts.redo' },
      { keys: 'Ctrl/Cmd + V', labelKey: 'shortcuts.paste' },
      { keys: 'Delete / Backspace', labelKey: 'shortcuts.del' },
      { keys: 'Esc', labelKey: 'shortcuts.esc' },
    ],
  },
]

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const { t } = useT()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  if (!open) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <Keyboard className="h-4 w-4 text-indigo-500" />
            <span>{t('shortcuts.title')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('animatic.close')}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {GROUPS.map((group) => (
            <div key={group.titleKey}>
              <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {t(group.titleKey)}
              </h3>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div key={item.keys} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-600 dark:text-zinc-300">{t(item.labelKey)}</span>
                    <kbd className="shrink-0 rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 border-t border-zinc-100 pt-3 text-center dark:border-zinc-800">
          <p className="text-[11px] text-zinc-400">{t('shortcuts.tagline')}</p>
          <div className="mt-2.5 flex flex-col items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500 dark:bg-zinc-800/60 dark:text-zinc-400 sm:flex-row">
            <span>{t('shortcuts.ossNote')}</span>
            <div className="flex flex-wrap items-center justify-center gap-3 font-medium">
              <a
                href="https://github.com/NickMoong/frameiea"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {t('shortcuts.githubRepo')}
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://github.com/NickMoong/frameiea/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-600 hover:text-zinc-900 hover:underline dark:text-zinc-300 dark:hover:text-white"
              >
                {t('shortcuts.reportIssue')}
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://github.com/NickMoong/frameiea/blob/main/LICENSE"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-600 hover:text-zinc-900 hover:underline dark:text-zinc-300 dark:hover:text-white"
              >
                {t('shortcuts.mitLicense')}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
