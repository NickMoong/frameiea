import { Component, lazy, type ComponentType, type ReactNode } from 'react'
import { t, type MessageKey } from '@/i18n'
import { useFrameieaStore } from '@/store/useFrameieaStore'

const RETRY_DELAY_MS = 800

class ChunkLoadError extends Error {}

// `any` as in the type of React.lazy itself: components with any props are accepted.
/** Loads a screen on demand, trying once more before giving up on a flaky connection. */
export function lazyScreen<C extends ComponentType<any>>(load: () => Promise<C>) {
  return lazy(async () => {
    try {
      return { default: await load() }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
      try {
        return { default: await load() }
      } catch (err) {
        throw new ChunkLoadError(err instanceof Error ? err.message : String(err))
      }
    }
  })
}

interface ChunkBoundaryProps {
  children: ReactNode
  /** The screen being shown; the notice goes away once this changes. */
  screen: string | null
  onClose: () => void
}

/**
 * Keeps the board usable when a screen cannot be downloaded, e.g. offline or right after a new
 * version was deployed. Any other error goes on to the error screen of the whole app.
 */
export class ChunkBoundary extends Component<ChunkBoundaryProps, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidUpdate(prev: ChunkBoundaryProps) {
    if (this.state.error && prev.screen !== this.props.screen) this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (!(error instanceof ChunkLoadError)) throw error
    const tr = (key: MessageKey) => t(useFrameieaStore.getState().lang, key)
    return (
      <div
        role="alert"
        data-testid="screen-load-error"
        className="no-print fixed inset-x-4 bottom-20 z-[60] mx-auto max-w-sm rounded-2xl border border-zinc-200 bg-white p-4 text-center shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
      >
        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {tr('load.screenFailedTitle')}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
          {tr('load.screenFailedBody')}
        </p>
        <div className="mt-3 flex justify-center gap-2">
          <button
            type="button"
            onClick={this.props.onClose}
            className="rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {tr('script.cancel')}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {tr('load.reload')}
          </button>
        </div>
      </div>
    )
  }
}
