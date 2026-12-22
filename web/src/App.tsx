import { useEffect } from 'react'
import { getDict, syncDocumentLocale } from './i18n'
import { detectInitialLocale } from './storage/seed'

export default function App() {
  const locale = detectInitialLocale()
  const dict = getDict(locale)

  useEffect(() => {
    syncDocumentLocale(locale)
  }, [locale])

  return (
    <main className="min-h-screen bg-background text-text flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-xl border border-border bg-surface p-6 text-center space-y-2 shadow-sm">
        <h1 className="text-xl font-semibold text-primary">{dict.app.title}</h1>
        <p className="text-sm text-text-muted">{dict.app.tagline}</p>
      </div>
    </main>
  )
}
