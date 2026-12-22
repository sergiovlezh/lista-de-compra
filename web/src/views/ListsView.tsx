import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive } from 'lucide-react'
import { computeListTotals, type ListState } from '../domain'
import { formatMoneyMinor, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export function ListsView() {
  const data = useAppStore((s) => s.data)
  const setListArchived = useAppStore((s) => s.setListArchived)
  const dict = getDict(data.settings.locale)

  const [stateFilter, setStateFilter] = useState<'all' | ListState>('all')
  const [storeFilter, setStoreFilter] = useState<string>('all')
  const [dateFilter, setDateFilter] = useState('')

  const storeName = (id: string) => data.stores.find((s) => s.id === id)?.name ?? '—'

  const filtered = useMemo(
    () =>
      data.lists
        .filter((l) => {
          if (l.archived) return false
          if (stateFilter !== 'all' && l.state !== stateFilter) return false
          if (storeFilter !== 'all' && l.storeId !== storeFilter) return false
          if (dateFilter && l.date !== dateFilter) return false
          return true
        })
        .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.createdAt.localeCompare(a.createdAt))),
    [data.lists, stateFilter, storeFilter, dateFilter],
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-text">{dict.lists.title}</h1>
        <Link
          to="/"
          className="rounded-xl bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover"
        >
          + {dict.home.newList}
        </Link>
      </div>

      <div className="grid gap-2 rounded-2xl border border-border bg-surface p-3 sm:grid-cols-3">
        <div>
          <label htmlFor="f-state" className="mb-1 block text-xs font-medium text-text-muted">
            {dict.lists.filterState}
          </label>
          <select
            id="f-state"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as 'all' | ListState)}
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm"
          >
            <option value="all">{dict.common.all}</option>
            <option value="planned">{dict.listState.planned}</option>
            <option value="in_progress">{dict.listState.in_progress}</option>
            <option value="finished">{dict.listState.finished}</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-store" className="mb-1 block text-xs font-medium text-text-muted">
            {dict.lists.filterStore}
          </label>
          <select
            id="f-store"
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm"
          >
            <option value="all">{dict.common.all}</option>
            {data.stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-date" className="mb-1 block text-xs font-medium text-text-muted">
            {dict.lists.filterDate}
          </label>
          <input
            id="f-date"
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
          {dict.common.empty}
        </div>
      ) : (
        <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
          {filtered.map((list) => {
            const totals = computeListTotals(list.state, list.items)
            const displayMinor =
              list.state === 'finished' ? totals.inCartMinor : totals.estimatedTotalMinor
            const badgeStyle =
              list.state === 'planned'
                ? 'bg-info-light text-info'
                : list.state === 'in_progress'
                  ? 'bg-warning-light text-warning'
                  : 'bg-primary-light text-primary'
            const activeItems = list.items.filter((i) => i.status !== 'discarded')
            const inCartCount = activeItems.filter((i) => i.status === 'in_cart').length
            return (
              <div key={list.id} className="flex items-center justify-between gap-2 p-4">
                <Link to={`/lists/${list.id}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-text truncate">{storeName(list.storeId)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeStyle}`}>
                      {dict.listState[list.state]}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-text-muted">
                    {list.date} · {interpolate(dict.lists.itemsCount, { inCart: inCartCount, total: activeItems.length })}
                  </div>
                </Link>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-semibold text-text">
                      {formatMoneyMinor(displayMinor, data.settings.locale, data.settings.currency)}
                    </div>
                    {totals.missingPriceCount > 0 && (
                      <div className="text-[11px] text-warning">
                        {totals.missingPriceCount === 1
                          ? dict.common.missingPriceOne
                          : interpolate(dict.common.missingPrices, { count: totals.missingPriceCount })}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={dict.common.archive}
                    onClick={() => {
                      if (window.confirm(dict.detail.deleteListConfirm)) {
                        setListArchived(list.id, true, `${dict.common.archived}: ${storeName(list.storeId)}`)
                      }
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-destructive"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
