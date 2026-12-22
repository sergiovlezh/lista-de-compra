import { Component, type ErrorInfo, type ReactNode } from 'react'
import { getDict } from '../i18n'
import { clearAppState, loadAppState } from '../storage/indexedDb'
import { detectInitialLocale } from '../storage/seed'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info)
  }

  handleDownloadBackup = async () => {
    const { state } = await loadAppState()
    const payload = JSON.stringify(state ?? { error: this.state.message }, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lista-de-compra-recovery-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  handleReset = async () => {
    await clearAppState()
    window.location.href = '/'
  }

  render() {
    if (!this.state.hasError) return this.props.children
    const dict = getDict(detectInitialLocale())
    return (
      <main className="min-h-screen bg-background text-text flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-border bg-surface p-6 space-y-4 shadow-sm">
          <h1 className="text-lg font-semibold text-destructive">{dict.app.errorBoundaryTitle}</h1>
          <p className="text-sm text-text-muted">{dict.app.errorBoundaryBody}</p>
          {this.state.message && (
            <pre className="rounded-lg bg-surface-muted p-3 text-xs overflow-x-auto">
              {this.state.message}
            </pre>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void this.handleDownloadBackup()}
              className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-text-inverse"
            >
              {dict.app.downloadBackup}
            </button>
            <button
              type="button"
              onClick={() => void this.handleReset()}
              className="w-full rounded-xl border border-destructive px-4 py-2.5 text-sm font-medium text-destructive"
            >
              {dict.app.resetApp}
            </button>
          </div>
        </div>
      </main>
    )
  }
}
