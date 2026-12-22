import { AlertTriangle, BookOpen, Briefcase, Download, ListChecks, PackageCheck, Settings } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { UndoToast } from '../components/UndoToast'
import { getDict } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export function Layout() {
  const locale = useAppStore((s) => s.data.settings.locale)
  const persistenceError = useAppStore((s) => s.persistenceError)
  const exportJson = useAppStore((s) => s.exportJson)
  const dict = getDict(locale)

  const handleEmergencyDownload = () => {
    const json = exportJson(['settings_entities', 'history'])
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lista-de-compra-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const navItems = [
    { to: '/lists', label: dict.nav.lists, icon: ListChecks },
    { to: '/inventory', label: dict.nav.inventory, icon: PackageCheck },
    { to: '/trips', label: dict.nav.trips, icon: Briefcase },
    { to: '/catalog', label: dict.nav.catalog, icon: BookOpen },
    { to: '/settings', label: dict.nav.settings, icon: Settings },
  ]

  return (
    <div className="min-h-screen bg-background text-text flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-sm safe-area-inset-top">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="text-lg font-bold tracking-tight text-primary whitespace-nowrap">
            {dict.app.title}
          </Link>
          <nav className="hidden sm:flex items-center gap-1" aria-label="Main">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary-light text-primary'
                      : 'text-text-muted hover:bg-surface-muted hover:text-text'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
        {persistenceError && (
          <div className="border-t border-destructive/20 bg-destructive-light px-4 py-2 text-xs text-destructive">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {dict.app.persistenceError}
              </span>
              <button
                type="button"
                onClick={handleEmergencyDownload}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-destructive px-2.5 py-1 text-xs font-medium text-white"
              >
                <Download className="h-3.5 w-3.5" />
                {dict.app.downloadBackup}
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-4 pb-24 sm:pb-10">
        <Outlet />
      </main>

      <nav
        aria-label="Mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-sm sm:hidden safe-area-inset-bottom"
      >
        <div className="grid grid-cols-5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                  isActive ? 'text-primary' : 'text-text-muted'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-full px-1">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <UndoToast />
    </div>
  )
}
