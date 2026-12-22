import { useEffect, useState } from 'react'
import { minorToInputString, parsePriceToMinor } from '../domain'

interface PriceInputProps {
  valueMinor: number | null
  onChangeMinor: (minor: number | null) => void
  placeholder?: string
  id?: string
  ariaLabel?: string
  className?: string
}

export function PriceInput({
  valueMinor,
  onChangeMinor,
  placeholder = '0.00',
  id,
  ariaLabel,
  className = '',
}: PriceInputProps) {
  const [text, setText] = useState(minorToInputString(valueMinor))

  useEffect(() => {
    setText(minorToInputString(valueMinor))
  }, [valueMinor])

  const handleChange = (raw: string) => {
    setText(raw)
    if (!raw.trim()) {
      onChangeMinor(null)
      return
    }
    const parsed = parsePriceToMinor(raw)
    if (parsed !== null) {
      onChangeMinor(parsed)
    }
  }

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={text}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={() => setText(minorToInputString(valueMinor))}
      className={`w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none ${className}`}
    />
  )
}
