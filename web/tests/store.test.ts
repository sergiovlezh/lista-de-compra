import { beforeEach, describe, expect, it } from 'vitest'
import { computeStock } from '../src/domain'
import { useAppStore } from '../src/store/useAppStore'

describe('useAppStore shopping & inventory flows', () => {
  beforeEach(async () => {
    await useAppStore.getState().resetAllData()
  })

  it('plans a ProductGroup, fulfills with two different brands, finishes, and updates stock', () => {
    const store = useAppStore.getState()
    const exitoId = store.createStore('Éxito')
    const milkGroupId = store.createProductGroup('Leche', 'unit')
    const colantaId = store.createProduct({
      name: 'Leche Colanta',
      unitKind: 'unit',
      barcodes: ['770111'],
      groupId: milkGroupId,
      storeId: exitoId,
      priceMinor: 450000,
    })
    const alqueriaId = store.createProduct({
      name: 'Leche Alquería',
      unitKind: 'unit',
      barcodes: ['770222'],
      groupId: milkGroupId,
      storeId: exitoId,
      priceMinor: 480000,
    })

    const listId = store.createList({ storeId: exitoId, date: '2026-12-21' })
    store.addGroupToList({ listId, groupId: milkGroupId, qty: 2 })
    store.startList(listId)

    const scan1 = store.scanBarcodeIntoList({ listId, barcode: '770111' })
    expect(scan1?.kind).toBe('materialized_group')
    const scan2 = store.scanBarcodeIntoList({ listId, barcode: '770222' })
    expect(scan2?.kind).toBe('materialized_group')

    const updatedList = useAppStore.getState().data.lists.find((l) => l.id === listId)!
    expect(updatedList.items.filter((i) => i.kind === 'group')).toHaveLength(0)
    expect(updatedList.items.filter((i) => i.kind === 'product')).toHaveLength(2)

    store.finishList(listId, {})
    const stateAfter = useAppStore.getState().data
    expect(computeStock(colantaId, stateAfter.lists, stateAfter.inventoryEvents)).toBe(1)
    expect(computeStock(alqueriaId, stateAfter.lists, stateAfter.inventoryEvents)).toBe(1)
  })

  it('supports consume and mark out of stock with undo', () => {
    const store = useAppStore.getState()
    const productId = store.createProduct({ name: 'Arroz', unitKind: 'unit' })
    store.adjustProductStock(productId, 'set', 3)
    expect(computeStock(productId, useAppStore.getState().data.lists, useAppStore.getState().data.inventoryEvents)).toBe(3)

    store.consumeProduct(productId, 1, 'Consumed')
    expect(computeStock(productId, useAppStore.getState().data.lists, useAppStore.getState().data.inventoryEvents)).toBe(2)

    store.undoLastAction()
    expect(computeStock(productId, useAppStore.getState().data.lists, useAppStore.getState().data.inventoryEvents)).toBe(3)

    store.markProductOutOfStock(productId, 'Out')
    expect(computeStock(productId, useAppStore.getState().data.lists, useAppStore.getState().data.inventoryEvents)).toBe(0)
    store.undoLastAction()
    expect(computeStock(productId, useAppStore.getState().data.lists, useAppStore.getState().data.inventoryEvents)).toBe(3)
  })

  it('guards archiving default recipient', () => {
    const store = useAppStore.getState()
    const defaultId = store.data.recipients.find((r) => r.isDefault)!.id
    const res = store.setRecipientArchived(defaultId, true)
    expect(res).toEqual({ ok: false, code: 'cannot_archive_default_recipient' })

    const secondId = store.createRecipient('Mamá', false)
    store.setDefaultRecipient(secondId)
    expect(store.setRecipientArchived(defaultId, true)).toEqual({ ok: true })
  })
})
