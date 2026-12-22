import { useEffect, useRef } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { getDict } from '../i18n'
import { useAppStore } from '../store/useAppStore'

const AUTO_DISMISS_MS = 6000

/**
 * Accessible transient notification bar with Undo action:
 * - Consistent named region + pre-populated ARIA live region
 * - Pauses auto-dismiss while focus is inside the toast
 */
export function UndoToast() {
  const entry = useAppStore((s) => s.undoEntry)
  const locale = useAppStore((s) => s.data.settings.locale)
  const undoLastAction = useAppStore((s) => s.undoLastAction)
  const clearUndo = useAppStore((s) => s.clearUndo)
  const dict = getDict(locale)
  const containerRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!entry) return

    const nav = document as Document & { ariaNotify?: (msg: string) => void }
    if (typeof nav.ariaNotify === 'function') {
      nav.ariaNotify(`${entry.message}. ${dict.common.undo}`)
    }

    const startTimer = () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        if (containerRef.current?.contains(document.activeElement)) {
          startTimer()
          return
        }
        clearUndo()
      }, AUTO_DISMISS_MS)
    }

    startTimer()
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [entry, clearUndo, dict.common.undo])

  return (
    <div
      role="region"
      aria-label={dict.common.undo}
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6"
    >
      <div aria-live="polite" className="visually-hidden">
        {entry ? entry.message : ''}
      </div>
      {entry && (
        <div
          ref={containerRef}
          className="pointer-events-auto flex max-w-md w-full items-center justify-between gap-2 rounded-xl bg-text px-4 py-3 text-sm text-text-inverse shadow-lg"
        >
          <span className="truncate">{entry.message}</span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={undoLastAction}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-text-inverse hover:bg-secondary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {dict.common.undo}
            </button>
            <button
              type="button"
              onClick={clearUndo}
              aria-label={dict.common.close}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
