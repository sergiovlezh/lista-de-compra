import type { AppStateV2, Locale } from '../domain/types'
import { createId, nowIso } from '../domain/types'

export function detectInitialLocale(): Locale {
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en')) {
    return 'en'
  }
  return 'es'
}

export function createInitialState(locale: Locale = detectInitialLocale()): AppStateV2 {
  const ts = nowIso()
  return {
    schemaVersion: 2,
    settings: {
      locale,
      currency: locale === 'es' ? 'COP' : 'USD',
    },
    stores: [],
    recipients: [
      {
        id: createId(),
        name: locale === 'es' ? 'Nosotros' : 'Us',
        affectsStock: true,
        isDefault: true,
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    productGroups: [],
    products: [],
    trips: [],
    lists: [],
    inventoryEvents: [],
  }
}
