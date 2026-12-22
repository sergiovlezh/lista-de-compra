export type UnitKind = 'unit' | 'weight'
export type Locale = 'es' | 'en'
export type ListState = 'planned' | 'in_progress' | 'finished'
export type ItemStatus = 'planned' | 'in_cart' | 'discarded'
export type ExportSection = 'settings_entities' | 'history'

export interface Settings {
  locale: Locale
  currency: string
}

export interface Store {
  id: string
  name: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface Recipient {
  id: string
  name: string
  affectsStock: boolean
  isDefault: boolean
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductGroup {
  id: string
  name: string
  unitKind: UnitKind
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface StorePrice {
  priceMinor: number
  updatedAt: string
}

export interface Product {
  id: string
  name: string
  unitKind: UnitKind
  barcodes: string[]
  groupId: string | null
  pricesByStore: Record<string, StorePrice>
  trackSuggestions: boolean
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface Trip {
  id: string
  name: string
  date: string
  note: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface ConcreteListItem {
  id: string
  kind: 'product'
  productId: string
  groupId: null
  plannedGroupId: string | null
  recipientId: string
  status: ItemStatus
  plannedQty: number
  cartQty: number
  unitPriceMinor: number | null
  includeInStock: boolean
  nameSnapshot: string
  unitKindSnapshot: UnitKind
}

export interface GroupPlaceholderListItem {
  id: string
  kind: 'group'
  productId: null
  groupId: string
  plannedGroupId: null
  recipientId: string
  status: 'planned' | 'discarded'
  plannedQty: number
  cartQty: 0
  unitPriceMinor: number | null
  includeInStock: false
  nameSnapshot: string
  unitKindSnapshot: UnitKind
}

export type ListItem = ConcreteListItem | GroupPlaceholderListItem

export interface StoreList {
  id: string
  storeId: string
  tripId: string | null
  date: string
  note: string
  state: ListState
  finishedAt: string | null
  items: ListItem[]
  archived: boolean
  createdAt: string
  updatedAt: string
}

export type InventoryEvent =
  | {
      id: string
      productId: string
      type: 'consume'
      quantity: number
      timestamp: string
      seq: number
      note?: string
    }
  | {
      id: string
      productId: string
      type: 'stocktake'
      quantity: number
      timestamp: string
      seq: number
      note?: string
    }
  | {
      id: string
      productId: string
      type: 'adjust'
      mode: 'set' | 'delta'
      quantity: number
      timestamp: string
      seq: number
      note?: string
    }

export interface AppStateV2 {
  schemaVersion: 2
  settings: Settings
  stores: Store[]
  recipients: Recipient[]
  productGroups: ProductGroup[]
  products: Product[]
  trips: Trip[]
  lists: StoreList[]
  inventoryEvents: InventoryEvent[]
}

export interface ExportBundleV2 {
  schemaVersion: 2
  exportedAt: string
  sections: ExportSection[]
  settings?: Settings
  stores?: Store[]
  recipients?: Recipient[]
  productGroups?: ProductGroup[]
  products?: Product[]
  trips?: Trip[]
  lists?: StoreList[]
  inventoryEvents?: InventoryEvent[]
}

export type ArchiveResult =
  | { ok: true }
  | { ok: false; code: 'cannot_archive_default_recipient' | 'not_found' }

export function createId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function todayIsoDate(): string {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
