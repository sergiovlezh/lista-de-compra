import { useEffect, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import type { ExportSection, Locale } from '../domain'
import { getDict, locales } from '../i18n'
import { getStorageDiagnostics, type StorageDiagnostics } from '../storage/indexedDb'
import { useAppStore } from '../store/useAppStore'

const CURRENCIES = ['COP', 'USD', 'EUR', 'MXN']

export function SettingsView() {
  const data = useAppStore((s) => s.data)
  const lastScannerError = useAppStore((s) => s.lastScannerError)
  const setLocale = useAppStore((s) => s.setLocale)
  const setCurrency = useAppStore((s) => s.setCurrency)
  const exportJson = useAppStore((s) => s.exportJson)
  const importJson = useAppStore((s) => s.importJson)
  const dict = getDict(data.settings.locale)

  const [sectionEntities, setSectionEntities] = useState(true)
  const [sectionHistory, setSectionHistory] = useState(true)
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge')
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [diag, setDiag] = useState<StorageDiagnostics | null>(null)

  useEffect(() => {
    void getStorageDiagnostics().then(setDiag)
  }, [data.lists.length, data.inventoryEvents.length, data.products.length])

  const selectedSections = (): ExportSection[] => {
    const out: ExportSection[] = []
    if (sectionEntities) out.push('settings_entities')
    if (sectionHistory) out.push('history')
    return out
  }

  const downloadJson = (sections: ExportSection[], suffix: string) => {
    if (sections.length === 0) {
      setStatusMsg({ kind: 'error', text: dict.settings.importSelectSection })
      return
    }
    const json = exportJson(sections)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lista-de-compra-${suffix}-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportFile = async (file: File | null) => {
    if (!file) return
    const sections = selectedSections()
    if (sections.length === 0) {
      setStatusMsg({ kind: 'error', text: dict.settings.importSelectSection })
      return
    }
    const text = await file.text()
    const res = importJson(text, sections, importMode)
    if (res.ok) {
      setStatusMsg({ kind: 'ok', text: dict.settings.importSuccess })
    } else if (res.code === 'invalid_json') {
      setStatusMsg({ kind: 'error', text: dict.settings.importErrorInvalidJson })
    } else if (res.code === 'unsupported_schema_version') {
      setStatusMsg({ kind: 'error', text: dict.settings.importErrorVersion })
    } else {
      setStatusMsg({ kind: 'error', text: dict.settings.importErrorBundle })
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-text">{dict.settings.title}</h1>

      <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="s-locale" className="mb-1 block text-xs font-medium text-text-muted">
              {dict.settings.language}
            </label>
            <select
              id="s-locale"
              value={data.settings.locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm"
            >
              {Object.entries(locales).map(([code, meta]) => (
                <option key={code} value={code}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="s-currency" className="mb-1 block text-xs font-medium text-text-muted">
              {dict.settings.currency}
            </label>
            <select
              id="s-currency"
              value={data.settings.currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="rounded-xl bg-info-light/60 p-3 text-xs text-text-muted">{dict.settings.storageNotice}</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-text">{dict.settings.backupTitle}</h2>

        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={sectionEntities}
              onChange={(e) => setSectionEntities(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            {dict.settings.exportSectionEntities}
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={sectionHistory}
              onChange={(e) => setSectionHistory(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            {dict.settings.exportSectionHistory}
          </label>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-text-muted">{dict.settings.importMode}</div>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="import-mode"
                checked={importMode === 'merge'}
                onChange={() => setImportMode('merge')}
                className="accent-primary"
              />
              {dict.settings.importMerge}
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="import-mode"
                checked={importMode === 'replace'}
                onChange={() => setImportMode('replace')}
                className="accent-primary"
              />
              {dict.settings.importReplace}
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => downloadJson(selectedSections(), 'backup')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
          >
            <Download className="h-4 w-4" />
            {dict.settings.exportButton}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-muted">
            <Upload className="h-4 w-4" />
            {dict.settings.importButton}
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null
                e.target.value = ''
                void handleImportFile(f)
              }}
            />
          </label>
        </div>

        {statusMsg && (
          <div
            className={`rounded-xl px-3 py-2 text-xs font-medium ${
              statusMsg.kind === 'ok'
                ? 'bg-primary-light text-primary'
                : 'bg-destructive-light text-destructive'
            }`}
          >
            {statusMsg.text}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-text">{dict.settings.diagnosticsTitle}</h2>
          <button
            type="button"
            onClick={() => downloadJson(['settings_entities', 'history'], 'full')}
            className="text-xs font-medium text-primary underline"
          >
            {dict.settings.fullBackup}
          </button>
        </div>

        <dl className="grid gap-2 text-xs sm:grid-cols-2">
          <div className="rounded-xl bg-surface-muted p-3">
            <dt className="text-text-muted">{dict.settings.storageBackend}</dt>
            <dd className="font-semibold text-text mt-0.5">{diag?.backend ?? '—'}</dd>
          </div>
          <div className="rounded-xl bg-surface-muted p-3">
            <dt className="text-text-muted">{dict.settings.persistentStorage}</dt>
            <dd className="font-semibold text-text mt-0.5">
              {diag?.persisted === null || diag?.persisted === undefined
                ? dict.settings.unknown
                : diag.persisted
                  ? dict.common.yes
                  : dict.common.no}
            </dd>
          </div>
          <div className="rounded-xl bg-surface-muted p-3">
            <dt className="text-text-muted">{dict.settings.estimatedUsage}</dt>
            <dd className="font-semibold text-text mt-0.5">
              {diag?.usageBytes !== null && diag?.usageBytes !== undefined
                ? `${(diag.usageBytes / 1024).toFixed(1)} KB`
                : dict.settings.unknown}
            </dd>
          </div>
          <div className="rounded-xl bg-surface-muted p-3">
            <dt className="text-text-muted">{dict.settings.counts}</dt>
            <dd className="font-semibold text-text mt-0.5">
              {data.products.length}P · {data.productGroups.length}G · {data.stores.length}S ·{' '}
              {data.lists.length}L · {data.inventoryEvents.length}E
            </dd>
          </div>
        </dl>

        <div className="rounded-xl bg-surface-muted p-3 text-xs">
          <div className="text-text-muted">{dict.settings.lastScannerError}</div>
          <div className="mt-0.5 font-mono text-text break-all">
            {lastScannerError ?? dict.settings.noScannerError}
          </div>
        </div>
      </section>
    </div>
  )
}
