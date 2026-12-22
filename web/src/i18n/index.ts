import type { Locale, UnitKind } from '../domain/types'
import { en } from './en'
import { es, type TranslationDict } from './es'

export const locales: Record<Locale, { label: string; bcp47: string; dict: TranslationDict }> = {
  es: { label: 'Español', bcp47: 'es-CO', dict: es },
  en: { label: 'English', bcp47: 'en-US', dict: en },
}

export function getDict(locale: Locale): TranslationDict {
  return locales[locale]?.dict ?? es
}

export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`,
  )
}

export function syncDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
  document.title = getDict(locale).app.title
}

export function formatMoneyMinor(
  priceMinor: number | null,
  locale: Locale,
  currency: string,
): string {
  if (priceMinor === null) return getDict(locale).common.noPrice
  const bcp47 = locales[locale]?.bcp47 ?? 'es-CO'
  const amount = priceMinor / 100
  const hasCents = Math.abs(priceMinor % 100) !== 0
  try {
    return new Intl.NumberFormat(bcp47, {
      style: 'currency',
      currency,
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(hasCents ? 2 : 0)}`
  }
}

export function formatQuantity(qty: number, unitKind: UnitKind): string {
  if (unitKind === 'weight') {
    if (qty >= 1000 && qty % 100 === 0) {
      return `${(qty / 1000).toString().replace(/\.0$/, '')} kg`
    }
    return `${qty} g`
  }
  return String(qty)
}

export function formatDateTime(iso: string, locale: Locale): string {
  const bcp47 = locales[locale]?.bcp47 ?? 'es-CO'
  try {
    return new Intl.DateTimeFormat(bcp47, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}
