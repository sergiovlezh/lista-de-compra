import type { AppStateV2, ExportBundleV2, ExportSection } from './types'

export function buildExportBundle(
  state: AppStateV2,
  sections: ExportSection[],
  exportedAt: string,
): ExportBundleV2 {
  const uniqueSections = Array.from(new Set(sections))
  const bundle: ExportBundleV2 = {
    schemaVersion: 2,
    exportedAt,
    sections: uniqueSections,
  }

  if (uniqueSections.includes('settings_entities')) {
    bundle.settings = state.settings
    bundle.stores = state.stores
    bundle.recipients = state.recipients
    bundle.productGroups = state.productGroups
    bundle.products = state.products
  }

  if (uniqueSections.includes('history')) {
    bundle.trips = state.trips
    bundle.lists = state.lists
    bundle.inventoryEvents = state.inventoryEvents
  }

  return bundle
}

export type ParseImportResult =
  | { ok: true; bundle: ExportBundleV2 }
  | { ok: false; code: 'invalid_json' | 'unsupported_schema_version' | 'invalid_bundle' }

export function parseExportBundle(raw: string | unknown): ParseImportResult {
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { ok: false, code: 'invalid_json' }
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, code: 'invalid_bundle' }
  }

  const record = parsed as Record<string, unknown>
  if (record.schemaVersion !== 2) {
    return { ok: false, code: 'unsupported_schema_version' }
  }

  if (!Array.isArray(record.sections) || record.sections.length === 0) {
    return { ok: false, code: 'invalid_bundle' }
  }

  const validSections = record.sections.every(
    (s) => s === 'settings_entities' || s === 'history',
  )
  if (!validSections || typeof record.exportedAt !== 'string') {
    return { ok: false, code: 'invalid_bundle' }
  }

  return { ok: true, bundle: record as unknown as ExportBundleV2 }
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>()
  for (const item of existing) map.set(item.id, item)
  for (const item of incoming) map.set(item.id, item)
  return Array.from(map.values())
}

export function applyExportBundle(
  state: AppStateV2,
  bundle: ExportBundleV2,
  sectionsToApply: ExportSection[],
  mode: 'merge' | 'replace',
): AppStateV2 {
  const next: AppStateV2 = { ...state }

  if (sectionsToApply.includes('settings_entities') && bundle.sections.includes('settings_entities')) {
    if (bundle.settings) {
      next.settings = mode === 'replace' ? bundle.settings : { ...state.settings, ...bundle.settings }
    }
    if (bundle.stores) {
      next.stores = mode === 'replace' ? bundle.stores : mergeById(state.stores, bundle.stores)
    }
    if (bundle.recipients) {
      next.recipients =
        mode === 'replace' ? bundle.recipients : mergeById(state.recipients, bundle.recipients)
      // Ensure exactly one non-archived recipient is default
      const defaults = next.recipients.filter((r) => !r.archived && r.isDefault)
      if (defaults.length === 0) {
        const firstActive = next.recipients.find((r) => !r.archived)
        if (firstActive) {
          next.recipients = next.recipients.map((r) => ({ ...r, isDefault: r.id === firstActive.id }))
        }
      } else if (defaults.length > 1) {
        const keepId = defaults[0].id
        next.recipients = next.recipients.map((r) => ({ ...r, isDefault: r.id === keepId }))
      }
    }
    if (bundle.productGroups) {
      next.productGroups =
        mode === 'replace'
          ? bundle.productGroups
          : mergeById(state.productGroups, bundle.productGroups)
    }
    if (bundle.products) {
      next.products =
        mode === 'replace' ? bundle.products : mergeById(state.products, bundle.products)
    }
  }

  if (sectionsToApply.includes('history') && bundle.sections.includes('history')) {
    if (bundle.trips) {
      next.trips = mode === 'replace' ? bundle.trips : mergeById(state.trips, bundle.trips)
    }
    if (bundle.lists) {
      next.lists = mode === 'replace' ? bundle.lists : mergeById(state.lists, bundle.lists)
    }
    if (bundle.inventoryEvents) {
      next.inventoryEvents =
        mode === 'replace'
          ? bundle.inventoryEvents
          : mergeById(state.inventoryEvents, bundle.inventoryEvents)
    }
  }

  return next
}
