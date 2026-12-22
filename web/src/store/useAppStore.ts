import { create } from 'zustand'
import {
  applyExportBundle,
  buildExportBundle,
  canArchiveRecipient,
  createPlannedGroupItem,
  createPlannedProductItem,
  discardItem,
  finishList as domainFinishList,
  fulfillGroupPlaceholder,
  getDefaultRecipient,
  nextEventSeq,
  parseExportBundle,
  promoteDefaultRecipient,
  resolveScan,
  restoreItem,
  toggleItemCheck,
  type AppStateV2,
  type ArchiveResult,
  type ExportSection,
  type InventoryEvent,
  type ListItem,
  type Locale,
  type Product,
  type ProductGroup,
  type Recipient,
  type ScanResolution,
  type Store,
  type StoreList,
  type Trip,
  type UnitKind,
} from '../domain'
import { createId, nowIso, todayIsoDate } from '../domain/types'
import { syncDocumentLocale } from '../i18n'
import {
  clearAppState,
  loadAppState,
  requestPersistentStorage,
  saveAppState,
} from '../storage/indexedDb'
import { createInitialState } from '../storage/seed'

export interface UndoEntry {
  id: string
  message: string
  restore: () => void
}

export interface AppStoreState {
  data: AppStateV2
  hydrated: boolean
  persistenceError: string | null
  lastScannerError: string | null
  undoEntry: UndoEntry | null

  hydrate: () => Promise<void>
  clearPersistenceError: () => void
  setLastScannerError: (err: string | null) => void
  clearUndo: () => void
  undoLastAction: () => void
  resetAllData: () => Promise<void>

  // Settings
  setLocale: (locale: Locale) => void
  setCurrency: (currency: string) => void

  // Stores
  createStore: (name: string) => string
  updateStore: (id: string, name: string) => void
  setStoreArchived: (id: string, archived: boolean) => void

  // Recipients
  createRecipient: (name: string, affectsStock: boolean) => string
  updateRecipient: (id: string, patch: Partial<Pick<Recipient, 'name' | 'affectsStock'>>) => void
  setDefaultRecipient: (id: string) => void
  setRecipientArchived: (id: string, archived: boolean) => ArchiveResult

  // Product Groups
  createProductGroup: (name: string, unitKind: UnitKind) => string
  updateProductGroup: (id: string, patch: Partial<Pick<ProductGroup, 'name' | 'unitKind'>>) => void
  setProductGroupArchived: (id: string, archived: boolean) => void

  // Products
  createProduct: (input: {
    name: string
    unitKind: UnitKind
    barcodes?: string[]
    groupId?: string | null
    storeId?: string
    priceMinor?: number | null
    trackSuggestions?: boolean
  }) => string
  updateProduct: (
    id: string,
    patch: Partial<
      Pick<Product, 'name' | 'unitKind' | 'barcodes' | 'groupId' | 'trackSuggestions' | 'pricesByStore'>
    >,
  ) => void
  setProductStorePrice: (productId: string, storeId: string, priceMinor: number | null) => void
  setProductArchived: (id: string, archived: boolean) => void

  // Trips
  createTrip: (input: { name: string; date?: string; note?: string }) => string
  updateTrip: (id: string, patch: Partial<Pick<Trip, 'name' | 'date' | 'note'>>) => void
  setTripArchived: (id: string, archived: boolean) => void
  attachListToTrip: (listId: string, tripId: string | null) => void

  // Lists & items
  createList: (input: { storeId: string; date?: string; note?: string; tripId?: string | null }) => string
  updateListMeta: (id: string, patch: Partial<Pick<StoreList, 'storeId' | 'date' | 'note' | 'tripId'>>) => void
  setListArchived: (id: string, archived: boolean, undoLabel?: string) => void
  startList: (listId: string) => void
  finishList: (listId: string, stockDecisions: Record<string, boolean>) => void

  addProductToList: (params: {
    listId: string
    productId: string
    recipientId?: string
    qty?: number
  }) => string | null
  addGroupToList: (params: {
    listId: string
    groupId: string
    recipientId?: string
    qty?: number
  }) => string | null
  fulfillGroupWithProduct: (params: {
    listId: string
    placeholderId: string
    productId: string
    qty: number
  }) => void
  toggleListItemCheck: (listId: string, itemId: string) => void
  updateListItemQty: (listId: string, itemId: string, field: 'plannedQty' | 'cartQty', qty: number) => void
  updateListItemMeta: (
    listId: string,
    itemId: string,
    patch: {
      recipientId?: string
      unitPriceMinor?: number | null
      includeInStock?: boolean
      updateCatalogPrice?: boolean
    },
  ) => void
  discardListItem: (listId: string, itemId: string, undoLabel?: string) => void
  restoreListItem: (listId: string, itemId: string) => void
  removeListItem: (listId: string, itemId: string, undoLabel?: string) => void
  scanBarcodeIntoList: (params: {
    listId: string
    barcode: string
    preferredRecipientId?: string
    qtyStep?: number
  }) => ScanResolution | null

  // Inventory events
  consumeProduct: (productId: string, quantity: number, undoLabel?: string) => void
  adjustProductStock: (
    productId: string,
    mode: 'set' | 'delta',
    quantity: number,
    note?: string,
    undoLabel?: string,
  ) => void
  markProductOutOfStock: (productId: string, undoLabel?: string) => void
  markGroupOutOfStock: (groupId: string, undoLabel?: string) => void

  // Export / Import
  exportJson: (sections: ExportSection[]) => string
  importJson: (
    raw: string,
    sectionsToApply: ExportSection[],
    mode: 'merge' | 'replace',
  ) => { ok: true } | { ok: false; code: 'invalid_json' | 'unsupported_schema_version' | 'invalid_bundle' }
}

const initialSeed = createInitialState()

function persistState(next: AppStateV2, set: (partial: Partial<AppStoreState>) => void): void {
  void saveAppState(next).then((res) => {
    if (!res.ok) {
      set({ persistenceError: res.error ?? 'Failed to save data' })
    } else {
      set({ persistenceError: null })
    }
  })
}

export const useAppStore = create<AppStoreState>()((set, get) => {
  const commit = (
    updater: (data: AppStateV2) => AppStateV2,
    undo?: { message: string; previousData: AppStateV2 },
  ) => {
    const prev = get().data
    const next = updater(prev)
    if (next === prev) return
    set({
      data: next,
      ...(undo
        ? {
            undoEntry: {
              id: createId(),
              message: undo.message,
              restore: () => {
                const restored = undo.previousData
                set({ data: restored, undoEntry: null })
                persistState(restored, set)
              },
            },
          }
        : {}),
    })
    persistState(next, set)
  }

  return {
    data: initialSeed,
    hydrated: false,
    persistenceError: null,
    lastScannerError: null,
    undoEntry: null,

    hydrate: async () => {
      void requestPersistentStorage()
      const { state, error } = await loadAppState()
      if (state) {
        syncDocumentLocale(state.settings.locale)
        set({ data: state, hydrated: true, persistenceError: error })
      } else {
        const fresh = createInitialState()
        syncDocumentLocale(fresh.settings.locale)
        set({ data: fresh, hydrated: true, persistenceError: error })
        if (!error) {
          void saveAppState(fresh)
        }
      }
    },

    clearPersistenceError: () => set({ persistenceError: null }),
    setLastScannerError: (err) => set({ lastScannerError: err }),
    clearUndo: () => set({ undoEntry: null }),
    undoLastAction: () => {
      const entry = get().undoEntry
      if (entry) entry.restore()
    },

    resetAllData: async () => {
      await clearAppState()
      const fresh = createInitialState(get().data.settings.locale)
      syncDocumentLocale(fresh.settings.locale)
      set({ data: fresh, persistenceError: null, undoEntry: null })
      await saveAppState(fresh)
    },

    setLocale: (locale) => {
      syncDocumentLocale(locale)
      commit((d) => ({ ...d, settings: { ...d.settings, locale } }))
    },

    setCurrency: (currency) => {
      commit((d) => ({ ...d, settings: { ...d.settings, currency } }))
    },

    createStore: (name) => {
      const trimmed = name.trim()
      const id = createId()
      const ts = nowIso()
      const store: Store = { id, name: trimmed, archived: false, createdAt: ts, updatedAt: ts }
      commit((d) => ({ ...d, stores: [...d.stores, store] }))
      return id
    },

    updateStore: (id, name) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const ts = nowIso()
      commit((d) => ({
        ...d,
        stores: d.stores.map((s) => (s.id === id ? { ...s, name: trimmed, updatedAt: ts } : s)),
      }))
    },

    setStoreArchived: (id, archived) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        stores: d.stores.map((s) => (s.id === id ? { ...s, archived, updatedAt: ts } : s)),
      }))
    },

    createRecipient: (name, affectsStock) => {
      const id = createId()
      const ts = nowIso()
      commit((d) => {
        const hasDefault = d.recipients.some((r) => !r.archived && r.isDefault)
        const recipient: Recipient = {
          id,
          name: name.trim(),
          affectsStock,
          isDefault: !hasDefault,
          archived: false,
          createdAt: ts,
          updatedAt: ts,
        }
        return { ...d, recipients: [...d.recipients, recipient] }
      })
      return id
    },

    updateRecipient: (id, patch) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        recipients: d.recipients.map((r) =>
          r.id === id
            ? {
                ...r,
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.affectsStock !== undefined ? { affectsStock: patch.affectsStock } : {}),
                updatedAt: ts,
              }
            : r,
        ),
      }))
    },

    setDefaultRecipient: (id) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        recipients: promoteDefaultRecipient(d.recipients, id, ts),
      }))
    },

    setRecipientArchived: (id, archived) => {
      if (archived) {
        const check = canArchiveRecipient(get().data.recipients, id)
        if (!check.ok) return check
      }
      const ts = nowIso()
      commit((d) => ({
        ...d,
        recipients: d.recipients.map((r) => (r.id === id ? { ...r, archived, updatedAt: ts } : r)),
      }))
      return { ok: true }
    },

    createProductGroup: (name, unitKind) => {
      const id = createId()
      const ts = nowIso()
      const group: ProductGroup = {
        id,
        name: name.trim(),
        unitKind,
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      commit((d) => ({ ...d, productGroups: [...d.productGroups, group] }))
      return id
    },

    updateProductGroup: (id, patch) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        productGroups: d.productGroups.map((g) =>
          g.id === id
            ? {
                ...g,
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.unitKind !== undefined ? { unitKind: patch.unitKind } : {}),
                updatedAt: ts,
              }
            : g,
        ),
      }))
    },

    setProductGroupArchived: (id, archived) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        productGroups: d.productGroups.map((g) => (g.id === id ? { ...g, archived, updatedAt: ts } : g)),
      }))
    },

    createProduct: (input) => {
      const id = createId()
      const ts = nowIso()
      const barcodes = Array.from(
        new Set((input.barcodes ?? []).map((b) => b.trim()).filter(Boolean)),
      )
      const pricesByStore: Product['pricesByStore'] = {}
      if (input.storeId && input.priceMinor !== undefined && input.priceMinor !== null) {
        pricesByStore[input.storeId] = { priceMinor: Math.max(0, Math.round(input.priceMinor)), updatedAt: ts }
      }
      const product: Product = {
        id,
        name: input.name.trim(),
        unitKind: input.unitKind,
        barcodes,
        groupId: input.groupId ?? null,
        pricesByStore,
        trackSuggestions: input.trackSuggestions ?? true,
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      commit((d) => ({ ...d, products: [...d.products, product] }))
      return id
    },

    updateProduct: (id, patch) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        products: d.products.map((p) => {
          if (p.id !== id) return p
          const nextBarcodes =
            patch.barcodes !== undefined
              ? Array.from(new Set(patch.barcodes.map((b) => b.trim()).filter(Boolean)))
              : p.barcodes
          return {
            ...p,
            ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
            ...(patch.unitKind !== undefined ? { unitKind: patch.unitKind } : {}),
            barcodes: nextBarcodes,
            ...(patch.groupId !== undefined ? { groupId: patch.groupId } : {}),
            ...(patch.trackSuggestions !== undefined ? { trackSuggestions: patch.trackSuggestions } : {}),
            ...(patch.pricesByStore !== undefined ? { pricesByStore: patch.pricesByStore } : {}),
            updatedAt: ts,
          }
        }),
      }))
    },

    setProductStorePrice: (productId, storeId, priceMinor) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        products: d.products.map((p) => {
          if (p.id !== productId) return p
          const nextPrices = { ...p.pricesByStore }
          if (priceMinor === null) {
            delete nextPrices[storeId]
          } else {
            nextPrices[storeId] = { priceMinor: Math.max(0, Math.round(priceMinor)), updatedAt: ts }
          }
          return { ...p, pricesByStore: nextPrices, updatedAt: ts }
        }),
      }))
    },

    setProductArchived: (id, archived) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        products: d.products.map((p) => (p.id === id ? { ...p, archived, updatedAt: ts } : p)),
      }))
    },

    createTrip: (input) => {
      const id = createId()
      const ts = nowIso()
      const trip: Trip = {
        id,
        name: input.name.trim(),
        date: input.date ?? todayIsoDate(),
        note: input.note ?? '',
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      commit((d) => ({ ...d, trips: [...d.trips, trip] }))
      return id
    },

    updateTrip: (id, patch) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        trips: d.trips.map((t) =>
          t.id === id
            ? {
                ...t,
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.date !== undefined ? { date: patch.date } : {}),
                ...(patch.note !== undefined ? { note: patch.note } : {}),
                updatedAt: ts,
              }
            : t,
        ),
      }))
    },

    setTripArchived: (id, archived) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        trips: d.trips.map((t) => (t.id === id ? { ...t, archived, updatedAt: ts } : t)),
      }))
    },

    attachListToTrip: (listId, tripId) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) => (l.id === listId ? { ...l, tripId, updatedAt: ts } : l)),
      }))
    },

    createList: (input) => {
      const id = createId()
      const ts = nowIso()
      const list: StoreList = {
        id,
        storeId: input.storeId,
        tripId: input.tripId ?? null,
        date: input.date ?? todayIsoDate(),
        note: input.note ?? '',
        state: 'planned',
        finishedAt: null,
        items: [],
        archived: false,
        createdAt: ts,
        updatedAt: ts,
      }
      commit((d) => ({ ...d, lists: [...d.lists, list] }))
      return id
    },

    updateListMeta: (id, patch) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) => (l.id === id ? { ...l, ...patch, updatedAt: ts } : l)),
      }))
    },

    setListArchived: (id, archived, undoLabel) => {
      const prev = get().data
      const ts = nowIso()
      commit(
        (d) => ({
          ...d,
          lists: d.lists.map((l) => (l.id === id ? { ...l, archived, updatedAt: ts } : l)),
        }),
        undoLabel ? { message: undoLabel, previousData: prev } : undefined,
      )
    },

    startList: (listId) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) =>
          l.id === listId && l.state === 'planned' ? { ...l, state: 'in_progress', updatedAt: ts } : l,
        ),
      }))
    },

    finishList: (listId, stockDecisions) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) => (l.id === listId ? domainFinishList(l, stockDecisions, ts) : l)),
      }))
    },

    addProductToList: ({ listId, productId, recipientId, qty }) => {
      const data = get().data
      const list = data.lists.find((l) => l.id === listId)
      const product = data.products.find((p) => p.id === productId)
      const recipient =
        (recipientId ? data.recipients.find((r) => r.id === recipientId) : undefined) ??
        getDefaultRecipient(data.recipients)
      if (!list || !product || !recipient) return null

      const amount = qty ?? (product.unitKind === 'weight' ? 500 : 1)
      const existing = list.items.find(
        (i) =>
          i.kind === 'product' &&
          i.status !== 'discarded' &&
          i.productId === product.id &&
          i.recipientId === recipient.id,
      )
      const ts = nowIso()
      let itemId: string

      if (existing && existing.kind === 'product') {
        itemId = existing.id
        commit((d) => ({
          ...d,
          lists: d.lists.map((l) => {
            if (l.id !== listId) return l
            return {
              ...l,
              updatedAt: ts,
              items: l.items.map((item) => {
                if (item.id !== existing.id || item.kind !== 'product') return item
                if (l.state === 'planned') {
                  return { ...item, plannedQty: item.plannedQty + Math.max(1, Math.round(amount)) }
                }
                return {
                  ...item,
                  status: 'in_cart',
                  cartQty: item.cartQty + Math.max(1, Math.round(amount)),
                }
              }),
            }
          }),
        }))
        return itemId
      }

      const newItem = createPlannedProductItem({
        product,
        storeId: list.storeId,
        recipient,
        qty: amount,
        listState: list.state,
      })
      itemId = newItem.id
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) =>
          l.id === listId ? { ...l, items: [...l.items, newItem], updatedAt: ts } : l,
        ),
      }))
      return itemId
    },

    addGroupToList: ({ listId, groupId, recipientId, qty }) => {
      const data = get().data
      const list = data.lists.find((l) => l.id === listId)
      const group = data.productGroups.find((g) => g.id === groupId)
      const recipient =
        (recipientId ? data.recipients.find((r) => r.id === recipientId) : undefined) ??
        getDefaultRecipient(data.recipients)
      if (!list || !group || !recipient) return null

      const amount = qty ?? (group.unitKind === 'weight' ? 500 : 1)
      const existing = list.items.find(
        (i) =>
          i.kind === 'group' &&
          i.status === 'planned' &&
          i.groupId === group.id &&
          i.recipientId === recipient.id,
      )
      const ts = nowIso()

      if (existing && existing.kind === 'group') {
        commit((d) => ({
          ...d,
          lists: d.lists.map((l) =>
            l.id === listId
              ? {
                  ...l,
                  updatedAt: ts,
                  items: l.items.map((item) =>
                    item.id === existing.id && item.kind === 'group'
                      ? { ...item, plannedQty: item.plannedQty + Math.max(1, Math.round(amount)) }
                      : item,
                  ),
                }
              : l,
          ),
        }))
        return existing.id
      }

      const newItem = createPlannedGroupItem({
        group,
        storeId: list.storeId,
        products: data.products,
        recipient,
        qty: amount,
      })
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) =>
          l.id === listId ? { ...l, items: [...l.items, newItem], updatedAt: ts } : l,
        ),
      }))
      return newItem.id
    },

    fulfillGroupWithProduct: ({ listId, placeholderId, productId, qty }) => {
      const data = get().data
      const list = data.lists.find((l) => l.id === listId)
      const product = data.products.find((p) => p.id === productId)
      if (!list || !product) return
      const placeholder = list.items.find((i) => i.id === placeholderId && i.kind === 'group')
      if (!placeholder) return
      const recipient = data.recipients.find((r) => r.id === placeholder.recipientId)
      const ts = nowIso()

      commit((d) => ({
        ...d,
        lists: d.lists.map((l) => {
          if (l.id !== listId) return l
          return {
            ...l,
            state: l.state === 'planned' ? 'in_progress' : l.state,
            updatedAt: ts,
            items: fulfillGroupPlaceholder({
              items: l.items,
              placeholderId,
              product,
              storeId: l.storeId,
              qty,
              includeInStock: recipient ? recipient.affectsStock : true,
            }),
          }
        }),
      }))
    },

    toggleListItemCheck: (listId, itemId) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) => {
          if (l.id !== listId) return l
          const target = l.items.find((i) => i.id === itemId)
          if (!target || target.kind !== 'product') return l
          const nextItem = toggleItemCheck(target)
          const nextState = l.state === 'planned' && nextItem.status === 'in_cart' ? 'in_progress' : l.state
          return {
            ...l,
            state: nextState,
            updatedAt: ts,
            items: l.items.map((item) => (item.id === itemId ? nextItem : item)),
          }
        }),
      }))
    },

    updateListItemQty: (listId, itemId, field, qty) => {
      const safeQty = Math.max(0, Math.round(qty))
      const ts = nowIso()
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) => {
          if (l.id !== listId) return l
          return {
            ...l,
            updatedAt: ts,
            items: l.items.map((item): ListItem => {
              if (item.id !== itemId) return item
              if (item.kind === 'group') {
                if (field !== 'plannedQty') return item
                return { ...item, plannedQty: Math.max(1, safeQty) }
              }
              if (field === 'plannedQty') {
                return { ...item, plannedQty: Math.max(1, safeQty) }
              }
              if (safeQty === 0) {
                return {
                  ...item,
                  cartQty: 0,
                  status: item.plannedQty > 0 ? 'planned' : 'discarded',
                }
              }
              return { ...item, cartQty: safeQty, status: 'in_cart' }
            }),
          }
        }),
      }))
    },

    updateListItemMeta: (listId, itemId, patch) => {
      const ts = nowIso()
      commit((d) => {
        const list = d.lists.find((l) => l.id === listId)
        if (!list) return d
        const target = list.items.find((i) => i.id === itemId)
        if (!target) return d

        const nextLists = d.lists.map((l) => {
          if (l.id !== listId) return l
          return {
            ...l,
            updatedAt: ts,
            items: l.items.map((item): ListItem => {
              if (item.id !== itemId) return item
              const nextRecipientId = patch.recipientId ?? item.recipientId
              const nextPrice =
                patch.unitPriceMinor !== undefined ? patch.unitPriceMinor : item.unitPriceMinor
              if (item.kind === 'group') {
                return {
                  ...item,
                  recipientId: nextRecipientId,
                  unitPriceMinor: nextPrice,
                }
              }
              const recipientObj = d.recipients.find((r) => r.id === nextRecipientId)
              const nextInclude =
                patch.includeInStock !== undefined
                  ? patch.includeInStock
                  : patch.recipientId !== undefined && recipientObj
                    ? recipientObj.affectsStock
                    : item.includeInStock
              return {
                ...item,
                recipientId: nextRecipientId,
                unitPriceMinor: nextPrice,
                includeInStock: nextInclude,
              }
            }),
          }
        })

        let nextProducts = d.products
        if (
          patch.updateCatalogPrice &&
          target.kind === 'product' &&
          patch.unitPriceMinor !== undefined
        ) {
          const updatedPrice = patch.unitPriceMinor
          nextProducts = d.products.map((p) => {
            if (p.id !== target.productId) return p
            const prices = { ...p.pricesByStore }
            if (updatedPrice === null) {
              delete prices[list.storeId]
            } else {
              prices[list.storeId] = {
                priceMinor: Math.max(0, Math.round(updatedPrice)),
                updatedAt: ts,
              }
            }
            return { ...p, pricesByStore: prices, updatedAt: ts }
          })
        }

        return { ...d, lists: nextLists, products: nextProducts }
      })
    },

    discardListItem: (listId, itemId, undoLabel) => {
      const prev = get().data
      const ts = nowIso()
      commit(
        (d) => ({
          ...d,
          lists: d.lists.map((l) =>
            l.id === listId
              ? { ...l, updatedAt: ts, items: l.items.map((i) => (i.id === itemId ? discardItem(i) : i)) }
              : l,
          ),
        }),
        undoLabel ? { message: undoLabel, previousData: prev } : undefined,
      )
    },

    restoreListItem: (listId, itemId) => {
      const ts = nowIso()
      commit((d) => ({
        ...d,
        lists: d.lists.map((l) =>
          l.id === listId
            ? { ...l, updatedAt: ts, items: l.items.map((i) => (i.id === itemId ? restoreItem(i) : i)) }
            : l,
        ),
      }))
    },

    removeListItem: (listId, itemId, undoLabel) => {
      const prev = get().data
      const ts = nowIso()
      commit(
        (d) => ({
          ...d,
          lists: d.lists.map((l) =>
            l.id === listId ? { ...l, updatedAt: ts, items: l.items.filter((i) => i.id !== itemId) } : l,
          ),
        }),
        undoLabel ? { message: undoLabel, previousData: prev } : undefined,
      )
    },

    scanBarcodeIntoList: ({ listId, barcode, preferredRecipientId, qtyStep }) => {
      const data = get().data
      const list = data.lists.find((l) => l.id === listId)
      const defaultRecipient = getDefaultRecipient(data.recipients)
      if (!list || !defaultRecipient) return null

      const res = resolveScan({
        barcode,
        storeId: list.storeId,
        defaultRecipientId: defaultRecipient.id,
        preferredRecipientId,
        products: data.products,
        recipients: data.recipients,
        items: list.items,
        qtyStep,
      })

      if (
        res.kind === 'incremented_product' ||
        res.kind === 'materialized_group' ||
        res.kind === 'added_product'
      ) {
        const ts = nowIso()
        commit((d) => ({
          ...d,
          lists: d.lists.map((l) =>
            l.id === listId
              ? {
                  ...l,
                  state: l.state === 'planned' ? 'in_progress' : l.state,
                  items: res.items,
                  updatedAt: ts,
                }
              : l,
          ),
        }))
      }

      return res
    },

    consumeProduct: (productId, quantity, undoLabel) => {
      const qty = Math.round(quantity)
      if (qty <= 0) return
      const prev = get().data
      const ts = nowIso()
      const ev: InventoryEvent = {
        id: createId(),
        productId,
        type: 'consume',
        quantity: qty,
        timestamp: ts,
        seq: nextEventSeq(prev.inventoryEvents, ts),
      }
      commit(
        (d) => ({ ...d, inventoryEvents: [...d.inventoryEvents, ev] }),
        undoLabel ? { message: undoLabel, previousData: prev } : undefined,
      )
    },

    adjustProductStock: (productId, mode, quantity, note, undoLabel) => {
      const prev = get().data
      const ts = nowIso()
      const ev: InventoryEvent = {
        id: createId(),
        productId,
        type: 'adjust',
        mode,
        quantity: mode === 'set' ? Math.max(0, Math.round(quantity)) : Math.round(quantity),
        timestamp: ts,
        seq: nextEventSeq(prev.inventoryEvents, ts),
        ...(note ? { note } : {}),
      }
      commit(
        (d) => ({ ...d, inventoryEvents: [...d.inventoryEvents, ev] }),
        undoLabel ? { message: undoLabel, previousData: prev } : undefined,
      )
    },

    markProductOutOfStock: (productId, undoLabel) => {
      const prev = get().data
      const ts = nowIso()
      const ev: InventoryEvent = {
        id: createId(),
        productId,
        type: 'stocktake',
        quantity: 0,
        timestamp: ts,
        seq: nextEventSeq(prev.inventoryEvents, ts),
      }
      commit(
        (d) => ({ ...d, inventoryEvents: [...d.inventoryEvents, ev] }),
        undoLabel ? { message: undoLabel, previousData: prev } : undefined,
      )
    },

    markGroupOutOfStock: (groupId, undoLabel) => {
      const prev = get().data
      const members = prev.products.filter((p) => !p.archived && p.groupId === groupId)
      if (members.length === 0) return
      const ts = nowIso()
      let seq = nextEventSeq(prev.inventoryEvents, ts)
      const newEvents: InventoryEvent[] = members.map((p) => ({
        id: createId(),
        productId: p.id,
        type: 'stocktake',
        quantity: 0,
        timestamp: ts,
        seq: seq++,
      }))
      commit(
        (d) => ({ ...d, inventoryEvents: [...d.inventoryEvents, ...newEvents] }),
        undoLabel ? { message: undoLabel, previousData: prev } : undefined,
      )
    },

    exportJson: (sections) => {
      const bundle = buildExportBundle(get().data, sections, nowIso())
      return JSON.stringify(bundle, null, 2)
    },

    importJson: (raw, sectionsToApply, mode) => {
      const parsed = parseExportBundle(raw)
      if (!parsed.ok) return parsed
      commit((d) => applyExportBundle(d, parsed.bundle, sectionsToApply, mode))
      const updatedLocale = get().data.settings.locale
      syncDocumentLocale(updatedLocale)
      return { ok: true }
    },
  }
})
