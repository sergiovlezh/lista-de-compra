import { useEffect } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { getDict } from './i18n'
import { useAppStore } from './store/useAppStore'
import { HomeView } from './views/HomeView'
import { Layout } from './views/Layout'
import { ListDetailView } from './views/ListDetailView'
import { ListsView } from './views/ListsView'

function SectionPlaceholder({ title }: { title: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
      <h1 className="text-lg font-semibold text-text">{title}</h1>
    </div>
  )
}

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
          <Route path="inventory" element={<SectionPlaceholder title={dict.nav.inventory} />} />
          <Route path="trips" element={<SectionPlaceholder title={dict.nav.trips} />} />
          <Route path="catalog" element={<SectionPlaceholder title={dict.nav.catalog} />} />
          <Route path="settings" element={<SectionPlaceholder title={dict.nav.settings} />} />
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
