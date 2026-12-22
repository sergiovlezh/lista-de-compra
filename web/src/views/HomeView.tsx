import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, PackagePlus, Plus, ShoppingCart } from 'lucide-react'
import { computeListTotals, computeRestockSuggestions, todayIsoDate } from '../domain'
import { formatMoneyMinor, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export function HomeView() {
  const navigate = useNavigate()
  const data = useAppStore((s) => s.data)
  const createStore = useAppStore((s) => s.createStore)
  const createList = useAppStore((s) => s.createList)
  const dict = getDict(data.settings.locale)

  const activeStores = useMemo(() => data.stores.filter((s) => !s.archived), [data.stores])
  const activeTrips = useMemo(() => data.trips.filter((t) => !t.archived), [data.trips])

  const [selectedStoreId, setSelectedStoreId] = useState<string>(activeStores[0]?.id ?? '__new__')
  const [newStoreName, setNewStoreName] = useState('')
  const [date, setDate] = useState(todayIsoDate())
  const [tripId, setTripId] = useState('')

  const effectiveStoreId =
    activeStores.some((s) => s.id === selectedStoreId) ? selectedStoreId : '__new__'

  const activeLists = useMemo(
    () =>
      data.lists
        .filter((l) => !l.archived)
        .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.createdAt.localeCompare(a.createdAt))),
    [data.lists],
  )

  const inProgress = activeLists.filter((l) => l.state === 'in_progress')
  const recent = activeLists.slice(0, 5)

  const suggestions = useMemo(
    () =>
      computeRestockSuggestions({
        products: data.products,
        groups: data.productGroups,
        lists: data.lists,
        events: data.inventoryEvents,
      }),
    [data.products, data.productGroups, data.lists, data.inventoryEvents],
  )

  const storeName = (id: string) => data.stores.find((s) => s.id === id)?.name ?? '—'

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault()
    let storeId = effectiveStoreId
    if (storeId === '__new__') {
      const trimmed = newStoreName.trim()
      if (!trimmed) return
      storeId = createStore(trimmed)
      setSelectedStoreId(storeId)
      setNewStoreName('')
    }
    const listId = createList({
      storeId,
      date,
      tripId: tripId || null,
    })
    navigate(`/lists/${listId}`)
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-text">{dict.home.newList}</h2>
        <form onSubmit={handleCreateList} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="home-store" className="mb-1 block text-xs font-medium text-text-muted">
                {dict.home.storeLabel}
              </label>
              <select
                id="home-store"
                value={effectiveStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              >
                {activeStores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))}
                <option value="__new__">{dict.home.createStoreInline}</option>
              </select>
            </div>
            <div>
              <label htmlFor="home-date" className="mb-1 block text-xs font-medium text-text-muted">
                {dict.common.date}
              </label>
              <input
                id="home-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {effectiveStoreId === '__new__' && (
            <div>
              <label htmlFor="home-new-store" className="mb-1 block text-xs font-medium text-text-muted">
                {dict.home.newStoreName}
              </label>
              <input
                id="home-new-store"
                required
                value={newStoreName}
                onChange={(e) => setNewStoreName(e.target.value)}
                placeholder={dict.home.storePlaceholder}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>
          )}

          {activeTrips.length > 0 && (
            <div>
              <label htmlFor="home-trip" className="mb-1 block text-xs font-medium text-text-muted">
                {dict.home.tripLabel}
              </label>
              <select
                id="home-trip"
                value={tripId}
                onChange={(e) => setTripId(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              >
                <option value="">{dict.common.none}</option>
                {activeTrips.map((trip) => (
                  <option key={trip.id} value={trip.id}>
                    {trip.name} ({trip.date})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-hover touch-target sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {dict.common.create}
          </button>
        </form>
      </section>

      {inProgress.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-warning">
            <ShoppingCart className="h-4 w-4" />
            {dict.home.inProgressTitle}
          </h2>
          <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
            {inProgress.map((list) => {
              const totals = computeListTotals(list.state, list.items)
              const activeItems = list.items.filter((i) => i.status !== 'discarded')
              const inCartCount = activeItems.filter((i) => i.status === 'in_cart').length
              return (
                <Link
                  key={list.id}
                  to={`/lists/${list.id}`}
                  className="flex items-center justify-between gap-2 p-4 hover:bg-surface-muted"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-text truncate">{storeName(list.storeId)}</div>
                    <div className="text-xs text-text-muted">
                      {list.date} · {interpolate(dict.lists.itemsCount, { inCart: inCartCount, total: activeItems.length })}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold text-primary">
                      {formatMoneyMinor(totals.inCartMinor, data.settings.locale, data.settings.currency)}
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {dict.lists.inCart}
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {suggestions.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
              <PackagePlus className="h-4 w-4 text-accent" />
              {dict.home.restockTitle}
            </h2>
            <Link to="/inventory" className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              {dict.nav.inventory}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {suggestions.slice(0, 8).map((s) => (
              <Link
                key={s.key}
                to="/inventory"
                className="inline-flex items-center gap-1 rounded-full border border-accent/50 bg-accent-light px-3 py-1 text-xs font-medium text-text"
              >
                <span>{s.name}</span>
                {s.onActiveList && <span className="text-[10px] text-primary">•</span>}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text">{dict.home.recentTitle}</h2>
          {activeLists.length > 5 && (
            <Link to="/lists" className="text-xs font-medium text-primary">
              {dict.home.seeAll}
            </Link>
          )}
        </div>
        {recent.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
            {dict.home.noLists}
          </div>
        ) : (
          <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
            {recent.map((list) => {
              const totals = computeListTotals(list.state, list.items)
              const displayMinor =
                list.state === 'finished' ? totals.inCartMinor : totals.estimatedTotalMinor
              const badgeStyle =
                list.state === 'planned'
                  ? 'bg-info-light text-info'
                  : list.state === 'in_progress'
                    ? 'bg-warning-light text-warning'
                    : 'bg-primary-light text-primary'
              return (
                <Link
                  key={list.id}
                  to={`/lists/${list.id}`}
                  className="flex items-center justify-between gap-3 p-4 hover:bg-surface-muted"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-text">{storeName(list.storeId)}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeStyle}`}>
                        {dict.listState[list.state]}
                      </span>
                    </div>
                    <div className="text-xs text-text-muted mt-0.5">{list.date}</div>
                  </div>
                  <div className="text-right shrink-0">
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
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
