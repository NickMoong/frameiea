import { Component, type ErrorInfo, type ReactNode } from 'react'
import { SITE_CONFIG } from '@/config/site'

type FallbackLang = 'en' | 'ko'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
  errorInfo: ErrorInfo | null
  backupStatus: string | null
  isExporting: boolean
  isResetting: boolean
}

const KNOWN_WORKSPACE_KEYS = [
  'frameiea_workspace_v2',
  'frameiea_auf_v1',
  'frameiea:active-doc:v1',
  'frameiea:project-list:v1',
  'frameiea:active-id:v1',
] as const

const COPY = {
  en: {
    title: 'Something went wrong in the studio',
    subtitle:
      'Your storyboards are stored locally in your browser. Use the recovery actions below to reload, export an emergency backup, or reset local storage.',
    reload: 'Reload Application',
    exportBackup: 'Export Emergency Workspace Backup',
    exporting: 'Exporting Backup...',
    resetWorkspace: 'Reset Local Workspace',
    resetting: 'Resetting...',
    resetConfirm:
      'Reset local Frameiea workspace data in this browser? Export an emergency backup first if you have unsaved projects. This cannot be undone.',
    backupSuccess: (count: number) =>
      `Exported emergency backup (${count} stored item${count === 1 ? '' : 's'}) as JSON.`,
    backupEmpty:
      'Exported emergency backup JSON (no stored IndexedDB or workspace entries were found).',
    backupFailed: 'Could not read browser storage for emergency backup.',
    resetFailed: 'Could not clear browser storage cleanly. Try clearing site data in your browser.',
    detailsSummary: 'Error details',
    noErrorMessage: 'Unknown rendering error',
    reportLabel: 'Report this issue on GitHub',
  },
  ko: {
    title: '스튜디오에서 예기치 않은 오류가 발생했습니다',
    subtitle:
      '작업 중인 스토리보드는 브라우저 로컬 저장소에 보관되어 있습니다. 아래 복구 작업으로 새로고침하거나, 긴급 백업을 내려받거나, 로컬 작업 공간을 초기화할 수 있습니다.',
    reload: '앱 새로고침',
    exportBackup: '긴급 작업 공간 백업 내보내기',
    exporting: '백업 내보내는 중...',
    resetWorkspace: '로컬 작업 공간 초기화',
    resetting: '초기화 중...',
    resetConfirm:
      '이 브라우저에 저장된 Frameiea 로컬 작업 공간 데이터를 모두 삭제하고 초기화할까요? 필요한 프로젝트가 있다면 먼저 긴급 백업을 내보내세요. 이 작업은 되돌릴 수 없습니다.',
    backupSuccess: (count: number) =>
      `긴급 백업 JSON 파일을 내려받았습니다 (저장 항목 ${count}개).`,
    backupEmpty:
      '긴급 백업 JSON 파일을 내려받았습니다 (저장된 IndexedDB 또는 작업 공간 항목이 없습니다).',
    backupFailed: '긴급 백업을 위해 브라우저 저장소를 읽지 못했습니다.',
    resetFailed:
      '브라우저 저장소를 완전히 비우지 못했습니다. 브라우저 설정에서 사이트 데이터를 삭제해 보세요.',
    detailsSummary: '오류 상세 정보',
    noErrorMessage: '알 수 없는 렌더링 오류',
    reportLabel: 'GitHub Issues에 오류 제보하기',
  },
} as const

function getSafeLang(): FallbackLang {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem('frameiea:lang') === 'ko' ? 'ko' : 'en'
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return 'en'
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    errorInfo: null,
    backupStatus: null,
    isExporting: false,
    isResetting: false,
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error,
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({ errorInfo })
    console.error(`[${SITE_CONFIG.appName} ErrorBoundary]`, error, errorInfo)
  }

  private handleReload = (): void => {
    window.location.reload()
  }

  private handleExportBackup = async (): Promise<void> => {
    const lang = getSafeLang()
    const copy = COPY[lang]
    this.setState({ isExporting: true, backupStatus: null })

    try {
      const indexedDb: Record<string, unknown> = {}
      const localStorageData: Record<string, string> = {}

      try {
        const idb = await import('idb-keyval')
        if (typeof idb.entries === 'function') {
          const allEntries = await idb.entries<IDBValidKey, unknown>()
          for (const [key, value] of allEntries) {
            indexedDb[String(key)] = value
          }
        }
        if (typeof idb.get === 'function') {
          for (const key of KNOWN_WORKSPACE_KEYS) {
            if (!(key in indexedDb)) {
              const val = await idb.get(key)
              if (val !== undefined) {
                indexedDb[key] = val
              }
            }
          }
        }
      } catch {
        // Continue with localStorage snapshot even if IndexedDB is unavailable
      }

      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          for (let i = 0; i < window.localStorage.length; i += 1) {
            const key = window.localStorage.key(i)
            if (
              key &&
              (key.startsWith('frameiea') ||
                key === 'frameiea_workspace_v2' ||
                key === 'frameiea_auf_v1')
            ) {
              const val = window.localStorage.getItem(key)
              if (val !== null) {
                localStorageData[key] = val
              }
            }
          }
        }
      } catch {
        // Ignore localStorage access errors
      }

      const payload = {
        app: SITE_CONFIG.appName,
        version: SITE_CONFIG.appVersion,
        exportedAt: new Date().toISOString(),
        indexedDb,
        localStorage: localStorageData,
      }

      const json = JSON.stringify(payload, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)

      try {
        const dateStamp = new Date().toISOString().slice(0, 10)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = `frameiea-emergency-backup-${dateStamp}.json`
        document.body.appendChild(anchor)
        anchor.click()
        document.body.removeChild(anchor)
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }

      const itemCount = Object.keys(indexedDb).length + Object.keys(localStorageData).length
      this.setState({
        backupStatus: itemCount > 0 ? copy.backupSuccess(itemCount) : copy.backupEmpty,
      })
    } catch {
      this.setState({ backupStatus: copy.backupFailed })
    } finally {
      this.setState({ isExporting: false })
    }
  }

  private handleResetWorkspace = async (): Promise<void> => {
    const lang = getSafeLang()
    const copy = COPY[lang]

    if (!window.confirm(copy.resetConfirm)) {
      return
    }

    this.setState({ isResetting: true, backupStatus: null })

    try {
      const idb = await import('idb-keyval')
      if (typeof idb.clear === 'function') {
        await idb.clear()
      } else if (typeof idb.keys === 'function' && typeof idb.del === 'function') {
        const allKeys = await idb.keys()
        for (const key of allKeys) {
          await idb.del(key)
        }
      }

      if (typeof idb.del === 'function') {
        for (const key of KNOWN_WORKSPACE_KEYS) {
          await idb.del(key)
        }
      }

      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem('frameiea_workspace_v2')
          window.localStorage.removeItem('frameiea_auf_v1')
        }
      } catch {
        // Ignore localStorage cleanup errors
      }

      window.location.reload()
    } catch {
      this.setState({
        isResetting: false,
        backupStatus: copy.resetFailed,
      })
    }
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children
    }

    const lang = getSafeLang()
    const copy = COPY[lang]
    const errorMessage = this.state.error?.message || copy.noErrorMessage
    const errorStack = this.state.error?.stack
    const componentStack = this.state.errorInfo?.componentStack

    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center bg-zinc-50 p-6 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
      >
        <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-300">
              {SITE_CONFIG.appName} v{SITE_CONFIG.appVersion}
            </span>
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {copy.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {copy.subtitle}
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-zinc-900"
            >
              {copy.reload}
            </button>

            <button
              type="button"
              onClick={() => {
                void this.handleExportBackup()
              }}
              disabled={this.state.isExporting}
              className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              {this.state.isExporting ? copy.exporting : copy.exportBackup}
            </button>

            <button
              type="button"
              onClick={() => {
                void this.handleResetWorkspace()
              }}
              disabled={this.state.isResetting}
              className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:text-rose-300"
            >
              {this.state.isResetting ? copy.resetting : copy.resetWorkspace}
            </button>
          </div>

          {this.state.backupStatus && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
            >
              {this.state.backupStatus}
            </p>
          )}

          <details className="mt-6 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <summary className="cursor-pointer select-none font-medium text-zinc-700 dark:text-zinc-300">
              {copy.detailsSummary}
            </summary>
            <div className="mt-3 space-y-2 overflow-auto font-mono text-[11px] leading-relaxed text-rose-700 dark:text-rose-300">
              <div className="break-words font-semibold">
                {this.state.error?.name ? `${this.state.error.name}: ` : ''}
                {errorMessage}
              </div>
              {errorStack && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-zinc-600 dark:text-zinc-400">
                  {errorStack}
                </pre>
              )}
              {componentStack && (
                <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words text-zinc-500 dark:text-zinc-500">
                  {componentStack}
                </pre>
              )}
            </div>
          </details>

          <div className="mt-5 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span>{SITE_CONFIG.licenseName} License</span>
            <a
              href={SITE_CONFIG.issuesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 underline-offset-4 hover:underline dark:text-indigo-400"
            >
              {copy.reportLabel}
            </a>
          </div>
        </div>
      </div>
    )
  }
}

export default ErrorBoundary
