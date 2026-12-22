import type { InventoryEvent, Product, ProductGroup, StoreList, UnitKind } from './types'

export type TimelineEntry = {
  id: string
  productId: string
  type: 'purchase' | 'consume' | 'adjust' | 'stocktake'
  mode?: 'set' | 'delta'
  quantity: number
  timestamp: string
  seq: number
  balanceAfter: number
  listId?: string
  itemId?: string
  note?: string
}

export interface ProductStockResult {
  productId: string
  stock: number
  tracked: boolean
  latestStocktake: { timestamp: string; seq: number } | null
  timeline: TimelineEntry[]
}

export interface GroupStockResult {
  groupId: string
  stock: number
  tracked: boolean
  unitKind: UnitKind
  variants: Array<{
    product: Product
    result: ProductStockResult
  }>
}

export interface RestockSuggestion {
  key: string
  kind: 'product' | 'group'
  id: string
  name: string
  unitKind: UnitKind
  onActiveList: boolean
}

function compareEntries(
  a: { timestamp: string; seq: number; id: string },
  b: { timestamp: string; seq: number; id: string },
): number {
  if (a.timestamp !== b.timestamp) return a.timestamp < b.timestamp ? -1 : 1
  if (a.seq !== b.seq) return a.seq - b.seq
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export function computeProductTimeline(
  productId: string,
  lists: StoreList[],
  events: InventoryEvent[],
): ProductStockResult {
  const raw: Array<Omit<TimelineEntry, 'balanceAfter'>> = []

  for (const list of lists) {
    if (list.archived || list.state !== 'finished' || !list.finishedAt) continue
    for (const item of list.items) {
      if (
        item.kind === 'product' &&
        item.productId === productId &&
        item.status === 'in_cart' &&
        item.includeInStock &&
        item.cartQty > 0
      ) {
        raw.push({
          id: `purchase:${list.id}:${item.id}`,
          productId,
          type: 'purchase',
          quantity: item.cartQty,
          timestamp: list.finishedAt,
          seq: 0,
          listId: list.id,
          itemId: item.id,
        })
      }
    }
  }

  for (const ev of events) {
    if (ev.productId !== productId) continue
    raw.push({
      id: ev.id,
      productId: ev.productId,
      type: ev.type,
      mode: ev.type === 'adjust' ? ev.mode : undefined,
      quantity: ev.quantity,
      timestamp: ev.timestamp,
      seq: ev.seq,
      note: ev.note,
    })
  }

  raw.sort(compareEntries)

  let running = 0
  let latestStocktake: { timestamp: string; seq: number } | null = null
  const timeline: TimelineEntry[] = []

  for (const entry of raw) {
    if (entry.type === 'purchase') {
      running += entry.quantity
    } else if (entry.type === 'consume') {
      running = Math.max(0, running - entry.quantity)
    } else if (entry.type === 'adjust') {
      if (entry.mode === 'set') {
        running = Math.max(0, entry.quantity)
      } else {
        running = Math.max(0, running + entry.quantity)
      }
    } else if (entry.type === 'stocktake') {
      running = Math.max(0, entry.quantity)
      latestStocktake = { timestamp: entry.timestamp, seq: entry.seq }
    }

    timeline.push({ ...entry, balanceAfter: running })
  }

  return {
    productId,
    stock: running,
    tracked: raw.length > 0,
    latestStocktake,
    timeline,
  }
}

export function computeStock(
  productId: string,
  lists: StoreList[],
  events: InventoryEvent[],
): number {
  return computeProductTimeline(productId, lists, events).stock
}

export function isListBehindStocktake(
  listFinishedAt: string | null,
  latestStocktake: { timestamp: string; seq: number } | null,
): boolean {
  if (!listFinishedAt || !latestStocktake) return false
  if (listFinishedAt < latestStocktake.timestamp) return true
  if (listFinishedAt === latestStocktake.timestamp && latestStocktake.seq > 0) return true
  return false
}

export function computeGroupStock(
  group: ProductGroup,
  products: Product[],
  lists: StoreList[],
  events: InventoryEvent[],
): GroupStockResult {
  const members = products.filter((p) => !p.archived && p.groupId === group.id)
  let total = 0
  let tracked = false
  const variants = members.map((product) => {
    const result = computeProductTimeline(product.id, lists, events)
    total += result.stock
    if (result.tracked) tracked = true
    return { product, result }
  })

  return {
    groupId: group.id,
    stock: total,
    tracked,
    unitKind: group.unitKind,
    variants,
  }
}

export function computeRestockSuggestions(params: {
  products: Product[]
  groups: ProductGroup[]
  lists: StoreList[]
  events: InventoryEvent[]
}): RestockSuggestion[] {
  const { products, groups, lists, events } = params

  const activeProductIds = new Set<string>()
  const activeGroupIds = new Set<string>()
  for (const list of lists) {
    if (list.archived || list.state === 'finished') continue
    for (const item of list.items) {
      if (item.status !== 'planned') continue
      if (item.kind === 'product') activeProductIds.add(item.productId)
      if (item.kind === 'group') activeGroupIds.add(item.groupId)
    }
  }

  const suggestions: RestockSuggestion[] = []

  // Standalone products
  for (const product of products) {
    if (product.archived || product.groupId !== null || !product.trackSuggestions) continue
    const result = computeProductTimeline(product.id, lists, events)
    if (result.tracked && result.stock === 0) {
      suggestions.push({
        key: `product:${product.id}`,
        kind: 'product',
        id: product.id,
        name: product.name,
        unitKind: product.unitKind,
        onActiveList: activeProductIds.has(product.id),
      })
    }
  }

  // Product groups
  for (const group of groups) {
    if (group.archived) continue
    const groupStock = computeGroupStock(group, products, lists, events)
    if (groupStock.tracked && groupStock.stock === 0) {
      suggestions.push({
        key: `group:${group.id}`,
        kind: 'group',
        id: group.id,
        name: group.name,
        unitKind: group.unitKind,
        onActiveList: activeGroupIds.has(group.id),
      })
    }
  }

  suggestions.sort((a, b) => a.name.localeCompare(b.name))
  return suggestions
}

export function nextEventSeq(events: InventoryEvent[], timestamp: string): number {
  let max = 0
  for (const ev of events) {
    if (ev.timestamp === timestamp && ev.seq > max) {
      max = ev.seq
    }
  }
  return max + 1
}
