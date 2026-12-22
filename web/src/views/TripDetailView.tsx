import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Link2Off, Plus } from 'lucide-react'
import { computeListTotals, computeTripTotals, todayIsoDate } from '../domain'
import { formatMoneyMinor, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export function TripDetailView() {
  const { tripId } = useParams<{ tripId: string }>()
  const navigate = useNavigate()
  const data = useAppStore((s) => s.data)
  const attachListToTrip = useAppStore((s) => s.attachListToTrip)
  const createList = useAppStore((s) => s.createList)
  const createStore = useAppStore((s) => s.createStore)
  const dict = getDict(data.settings.locale)
  const locale = data.settings.locale
  const currency = data.settings.currency

  const [newStoreName, setNewStoreName] = useState('')
  const [selectedExistingListId, setSelectedExistingListId] = useState('')

  const trip = data.trips.find((t) => t.id === tripId)

  const tripLists = useMemo(
    () => data.lists.filter((l) => !l.archived && l.tripId === tripId),
    [data.lists, tripId],
  )
  const unattachedLists = useMemo(
    () => data.lists.filter((l) => !l.archived && l.tripId === null),
    [data.lists],
  )
  const totals = useMemo(() => computeTripTotals(tripLists), [tripLists])

  if (!trip) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-6 text-center space-y-2">
        <p className="text-sm text-text-muted">{dict.app.notFoundBody}</p>
        <Link to="/trips" className="text-sm text-primary font-medium">
          ← {dict.trips.title}
        </Link>
      </div>
    )
  }

  const storeName = (id: string) => data.stores.find((s) => s.id === id)?.name ?? '—'
  const recipientName = (id: string) => data.recipients.find((r) => r.id === id)?.name ?? '—'

  return (
    <div className="space-y-5">
      <Link to="/trips" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
        <ArrowLeft className="h-4 w-4" />
        {dict.trips.title}
      </Link>

      <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text">{trip.name}</h1>
          <p className="text-xs text-text-muted">{trip.date}</p>
          {trip.note && <p className="text-sm text-text-muted mt-1">{trip.note}</p>}
        </div>
        <div className="text-right shrink-0">
          <div className="text-lg font-bold text-primary">
            {formatMoneyMinor(totals.estimatedTotalMinor, locale, currency)}
          </div>
          <div className="text-xs text-text-muted">{dict.trips.consolidatedTotal}</div>
          {totals.missingPriceCount > 0 && (
            <div className="text-[11px] text-warning">
              {interpolate(dict.common.missingPrices, { count: totals.missingPriceCount })}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-text">{dict.trips.listsInTrip}</h2>
        {tripLists.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface p-6 text-center text-sm text-text-muted">
            {dict.trips.noListsInTrip}
          </div>
        ) : (
          <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
            {tripLists.map((list) => {
              const lt = computeListTotals(list.state, list.items)
              return (
                <div key={list.id} className="flex items-center justify-between gap-2 p-4">
                  <Link to={`/lists/${list.id}`} className="min-w-0 flex-1">
                    <div className="font-semibold text-text truncate">{storeName(list.storeId)}</div>
                    <div className="text-xs text-text-muted">
                      {list.date} · {dict.listState[list.state]}
                    </div>
                  </Link>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold text-text">
                      {formatMoneyMinor(
                        list.state === 'finished' ? lt.inCartMinor : lt.estimatedTotalMinor,
                        locale,
                        currency,
                      )}
                    </span>
                    <button
                      type="button"
                      aria-label={dict.trips.removeFromTrip}
                      onClick={() => attachListToTrip(list.id, null)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-destructive"
                    >
                      <Link2Off className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {totals.byRecipient.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-text">{dict.trips.byRecipient}</h2>
          <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
            {totals.byRecipient.map((sub) => (
              <div key={sub.recipientId} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="font-medium text-text">{recipientName(sub.recipientId)}</span>
                <div className="text-right">
                  <div className="font-semibold text-text">
                    {formatMoneyMinor(sub.estimatedTotalMinor, locale, currency)}
                  </div>
                  {sub.missingPriceCount > 0 && (
                    <div className="text-[11px] text-warning">
                      {interpolate(dict.common.missingPrices, { count: sub.missingPriceCount })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-surface p-4 space-y-4">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-text">{dict.trips.attachExisting}</div>
          {unattachedLists.length === 0 ? (
            <p className="text-xs text-text-muted">{dict.trips.noUnattachedLists}</p>
          ) : (
            <div className="flex gap-2">
              <select
                value={selectedExistingListId}
                onChange={(e) => setSelectedExistingListId(e.target.value)}
                className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="">—</option>
                {unattachedLists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {storeName(l.storeId)} ({l.date})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedExistingListId}
                onClick={() => {
                  attachListToTrip(selectedExistingListId, trip.id)
                  setSelectedExistingListId('')
                }}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {dict.common.add}
              </button>
            </div>
          )}
        </div>

        <form
          className="space-y-2 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault()
            const trimmed = newStoreName.trim()
            if (!trimmed) return
            const existing = data.stores.find(
              (s) => !s.archived && s.name.toLowerCase() === trimmed.toLowerCase(),
            )
            const storeId = existing ? existing.id : createStore(trimmed)
            const newId = createList({ storeId, date: trip.date || todayIsoDate(), tripId: trip.id })
            setNewStoreName('')
            navigate(`/lists/${newId}`)
          }}
        >
          <div className="text-xs font-semibold text-text">{dict.trips.createNewInTrip}</div>
          <div className="flex gap-2">
            <input
              value={newStoreName}
              onChange={(e) => setNewStoreName(e.target.value)}
              placeholder={dict.home.storePlaceholder}
              className="flex-1 rounded-lg border border-border px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" />
              {dict.common.create}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
