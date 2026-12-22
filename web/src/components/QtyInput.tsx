import { useEffect, useState } from 'react'
import type { UnitKind } from '../domain'

interface QtyInputProps {
  value: number
  unitKind: UnitKind
  min?: number
  onCommit: (qty: number) => void
  ariaLabel?: string
  className?: string
}

export function QtyInput({
  value,
  unitKind,
  min = 1,
  onCommit,
  ariaLabel,
  className = '',
}: QtyInputProps) {
  const [text, setText] = useState(String(value))

  useEffect(() => {
    setText(String(value))
  }, [value])

  const commit = () => {
    const normalized = text.trim().replace(',', '.')
    const parsed = Number.parseFloat(normalized)
    if (!Number.isFinite(parsed)) {
      setText(String(value))
      return
    }
    const next = Math.max(min, Math.round(parsed))
    setText(String(next))
    if (next !== value) {
      onCommit(next)
    }
  }

  return (
    <div className={`inline-flex items-center gap-1 ${className}`}>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur()
          }
        }}
        className="w-16 rounded-lg border border-border bg-surface px-2 py-1 text-center text-sm font-medium text-text focus:border-primary focus:outline-none"
      />
      {unitKind === 'weight' && <span className="text-xs text-text-muted">g</span>}
    </div>
  )
}
