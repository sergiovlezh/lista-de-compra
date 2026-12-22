import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Archive, Briefcase, Plus } from 'lucide-react'
import { computeTripTotals, todayIsoDate } from '../domain'
import { formatMoneyMinor, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export function TripsView() {
  const navigate = useNavigate()
  const data = useAppStore((s) => s.data)
  const createTrip = useAppStore((s) => s.createTrip)
  const setTripArchived = useAppStore((s) => s.setTripArchived)
  const dict = getDict(data.settings.locale)

  const [name, setName] = useState('')
  const [date, setDate] = useState(todayIsoDate())
  const [note, setNote] = useState('')

  const activeTrips = useMemo(
    () =>
      data.trips
        .filter((t) => !t.archived)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt))),
    [data.trips],
  )

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const id = createTrip({ name: trimmed, date, note })
    setName('')
    setNote('')
    navigate(`/trips/${id}`)
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-text">{dict.trips.title}</h1>

      <form onSubmit={handleCreate} className="rounded-2xl border border-border bg-surface p-4 shadow-sm space-y-3">
        <h2 className="text-sm font-semibold text-text">{dict.trips.newTrip}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={dict.trips.tripNamePlaceholder}
            className="rounded-xl border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={dict.common.notes}
          className="w-full rounded-xl border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" />
          {dict.common.create}
        </button>
      </form>

      {activeTrips.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
          {dict.trips.noTrips}
        </div>
      ) : (
        <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
          {activeTrips.map((trip) => {
            const tripLists = data.lists.filter((l) => !l.archived && l.tripId === trip.id)
            const totals = computeTripTotals(tripLists)
            return (
              <div key={trip.id} className="flex items-center justify-between gap-2 p-4">
                <Link to={`/trips/${trip.id}`} className="flex items-center gap-3 min-w-0 flex-1">
                  <Briefcase className="h-5 w-5 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <div className="font-semibold text-text truncate">{trip.name}</div>
                    <div className="text-xs text-text-muted">
                      {trip.date} ·{' '}
                      {tripLists.length === 1
                        ? dict.trips.listCountOne
                        : interpolate(dict.trips.listCountMany, { count: tripLists.length })}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-semibold text-text">
                      {formatMoneyMinor(totals.estimatedTotalMinor, data.settings.locale, data.settings.currency)}
                    </div>
                    {totals.missingPriceCount > 0 && (
                      <div className="text-[11px] text-warning">
                        {interpolate(dict.common.missingPrices, { count: totals.missingPriceCount })}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={dict.common.archive}
                    onClick={() => setTripArchived(trip.id, true)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-destructive"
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
