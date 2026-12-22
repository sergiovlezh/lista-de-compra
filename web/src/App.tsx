import { useEffect } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { getDict } from './i18n'
import { useAppStore } from './store/useAppStore'
import { CatalogView } from './views/CatalogView'
import { HomeView } from './views/HomeView'
import { InventoryView } from './views/InventoryView'
import { Layout } from './views/Layout'
import { ListDetailView } from './views/ListDetailView'
import { ListsView } from './views/ListsView'
import { SettingsView } from './views/SettingsView'
import { TripDetailView } from './views/TripDetailView'
import { TripsView } from './views/TripsView'

function NotFoundView() {
  const locale = useAppStore((s) => s.data.settings.locale)
  const dict = getDict(locale)
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-surface p-8 text-center">
      <h1 className="text-lg font-semibold text-text">{dict.app.notFoundTitle}</h1>
      <p className="text-sm text-text-muted">{dict.app.notFoundBody}</p>
      <Link to="/" className="inline-block rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white">
        {dict.app.backHome}
      </Link>
    </div>
  )
}

function AppRoutes() {
  const hydrate = useAppStore((s) => s.hydrate)
  const hydrated = useAppStore((s) => s.hydrated)
  const locale = useAppStore((s) => s.data.settings.locale)
  const dict = getDict(locale)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  if (!hydrated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6 text-sm text-text-muted">
        {dict.app.loading}
      </main>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<HomeView />} />
          <Route path="lists" element={<ListsView />} />
          <Route path="lists/:listId" element={<ListDetailView />} />
          <Route path="inventory" element={<InventoryView />} />
          <Route path="trips" element={<TripsView />} />
          <Route path="trips/:tripId" element={<TripDetailView />} />
          <Route path="catalog" element={<CatalogView />} />
          <Route path="settings" element={<SettingsView />} />
          <Route path="*" element={<NotFoundView />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppRoutes />
    </ErrorBoundary>
  )
}
