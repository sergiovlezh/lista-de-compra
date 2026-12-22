import { beforeEach, describe, expect, it } from 'vitest'
import { computeTripTotals } from '../src/domain'
import { useAppStore } from '../src/store/useAppStore'

describe('Selective export/import & trips', () => {
  beforeEach(async () => {
    await useAppStore.getState().resetAllData()
  })

  it('exports and imports entities separately from history', async () => {
    const store = useAppStore.getState()
    const storeId = store.createStore('D1')
    const prodId = store.createProduct({
      name: 'Café',
      unitKind: 'unit',
      storeId,
      priceMinor: 1200000,
    })
    const listId = store.createList({ storeId, date: '2026-12-21' })
    store.addProductToList({ listId, productId: prodId, qty: 2 })

    const entitiesJson = store.exportJson(['settings_entities'])
    const historyJson = store.exportJson(['history'])

    await store.resetAllData()
    expect(useAppStore.getState().data.products).toHaveLength(0)

    expect(useAppStore.getState().importJson(entitiesJson, ['settings_entities'], 'replace')).toEqual({
      ok: true,
    })
    expect(useAppStore.getState().data.products).toHaveLength(1)
    expect(useAppStore.getState().data.lists).toHaveLength(0)

    expect(useAppStore.getState().importJson(historyJson, ['history'], 'merge')).toEqual({
      ok: true,
    })
    expect(useAppStore.getState().data.lists).toHaveLength(1)
  })

  it('rejects incompatible payloads without schemaVersion: 1 without mutating state', () => {
    const store = useAppStore.getState()
    store.createStore('Carulla')
    const res = store.importJson(JSON.stringify({ products: {}, lists: [] }), ['settings_entities'], 'replace')
    expect(res).toEqual({ ok: false, code: 'unsupported_schema_version' })
    expect(useAppStore.getState().data.stores).toHaveLength(1)
  })

  it('consolidates trip totals across multiple stores and recipients', () => {
    const store = useAppStore.getState()
    const s1 = store.createStore('Éxito')
    const s2 = store.createStore('D1')
    const rDefault = store.data.recipients[0].id
    const rMom = store.createRecipient('Mamá', false)
    const p1 = store.createProduct({ name: 'Papas', unitKind: 'weight', storeId: s1, priceMinor: 500000 })
    const p2 = store.createProduct({ name: 'Pan', unitKind: 'unit', storeId: s2, priceMinor: 400000 })

    const tripId = store.createTrip({ name: 'Mercado diciembre', date: '2026-12-21' })
    const l1 = store.createList({ storeId: s1, tripId, date: '2026-12-21' })
    const l2 = store.createList({ storeId: s2, tripId, date: '2026-12-21' })
    store.addProductToList({ listId: l1, productId: p1, recipientId: rDefault, qty: 700 })
    store.addProductToList({ listId: l2, productId: p2, recipientId: rMom, qty: 2 })

    const tripLists = useAppStore.getState().data.lists.filter((l) => l.tripId === tripId)
    const totals = computeTripTotals(tripLists)
    expect(totals.estimatedTotalMinor).toBe(350000 + 800000)
    expect(totals.byRecipient.find((r) => r.recipientId === rDefault)?.estimatedTotalMinor).toBe(350000)
    expect(totals.byRecipient.find((r) => r.recipientId === rMom)?.estimatedTotalMinor).toBe(800000)
  })
})
