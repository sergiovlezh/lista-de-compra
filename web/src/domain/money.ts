import type { UnitKind } from './types'

/**
 * Computes exact integer minor-unit subtotal (2 decimal places).
 * - 'unit': qty is whole units, priceMinor is per 1 unit.
 * - 'weight': qty is whole grams, priceMinor is per 1 kg (1000 g).
 */
export function computeLineTotalMinor(
  unitKind: UnitKind,
  qty: number,
  unitPriceMinor: number | null,
): number | null {
  if (unitPriceMinor === null) return null
  if (!Number.isFinite(qty) || qty <= 0) return 0
  if (unitKind === 'unit') {
    return Math.round(qty) * Math.round(unitPriceMinor)
  }
  return Math.round((Math.round(qty) * Math.round(unitPriceMinor)) / 1000)
}

/**
 * Parses a decimal string (accepting both comma and dot) into integer minor units (2 decimal places).
 * Returns null when empty or invalid.
 */
export function parsePriceToMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.')
  if (!cleaned) return null
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  const [wholePart, fracPart = ''] = cleaned.split('.')
  const whole = Number.parseInt(wholePart, 10)
  const frac = Number.parseInt(fracPart.padEnd(2, '0'), 10)
  if (!Number.isFinite(whole) || !Number.isFinite(frac)) return null
  return whole * 100 + frac
}

/**
 * Formats integer minor units to an editable decimal string (no currency symbol).
 */
export function minorToInputString(priceMinor: number | null): string {
  if (priceMinor === null) return ''
  const abs = Math.abs(Math.round(priceMinor))
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  const sign = priceMinor < 0 ? '-' : ''
  if (frac === 0) return `${sign}${whole}`
  return `${sign}${whole}.${String(frac).padStart(2, '0')}`
}

/**
 * Returns default step size for +/- controls: 1 unit or 100 g.
 */
export function defaultQtyStep(unitKind: UnitKind): number {
  return unitKind === 'weight' ? 100 : 1
}

/**
 * Returns initial cart quantity when scanning/adding a single pick.
 */
export function defaultScanStep(unitKind: UnitKind): number {
  return unitKind === 'weight' ? 500 : 1
}
