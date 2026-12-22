import { computeLineTotalMinor } from './money'
import type {
  ConcreteListItem,
  GroupPlaceholderListItem,
  ListItem,
  ListState,
  Product,
  ProductGroup,
  Recipient,
  StoreList,
} from './types'
import { createId } from './types'

export interface ListTotals {
  inCartMinor: number
  estimatedTotalMinor: number
  missingPriceCount: number
}

export interface RecipientSubtotal extends ListTotals {
  recipientId: string
  itemCount: number
}

export function computeListTotals(state: ListState, items: ListItem[]): ListTotals {
  let inCartMinor = 0
  let estimatedTotalMinor = 0
  let missingPriceCount = 0

  for (const item of items) {
    if (item.status === 'discarded') continue

    if (state === 'planned') {
      if (item.status !== 'planned') continue
      const total = computeLineTotalMinor(item.unitKindSnapshot, item.plannedQty, item.unitPriceMinor)
      if (total === null) missingPriceCount += 1
      else estimatedTotalMinor += total
      continue
    }

    if (state === 'in_progress') {
      if (item.status === 'in_cart') {
        const total = computeLineTotalMinor(item.unitKindSnapshot, item.cartQty, item.unitPriceMinor)
        if (total === null) missingPriceCount += 1
        else {
          inCartMinor += total
          estimatedTotalMinor += total
        }
      } else if (item.status === 'planned') {
        const total = computeLineTotalMinor(item.unitKindSnapshot, item.plannedQty, item.unitPriceMinor)
        if (total === null) missingPriceCount += 1
        else estimatedTotalMinor += total
      }
      continue
    }

    // finished
    if (item.status !== 'in_cart') continue
    const total = computeLineTotalMinor(item.unitKindSnapshot, item.cartQty, item.unitPriceMinor)
    if (total === null) missingPriceCount += 1
    else {
      inCartMinor += total
      estimatedTotalMinor += total
    }
  }

  return { inCartMinor, estimatedTotalMinor, missingPriceCount }
}

export function computeRecipientSubtotals(
  state: ListState,
  items: ListItem[],
): RecipientSubtotal[] {
  const map = new Map<string, ListItem[]>()

  for (const item of items) {
    if (item.status === 'discarded') continue
    if (state === 'finished' && item.status !== 'in_cart') continue
    if (state === 'planned' && item.status !== 'planned') continue

    const bucket = map.get(item.recipientId) ?? []
    bucket.push(item)
    map.set(item.recipientId, bucket)
  }

  const results: RecipientSubtotal[] = []
  for (const [recipientId, bucket] of map.entries()) {
    const totals = computeListTotals(state, bucket)
    results.push({
      recipientId,
      ...totals,
      itemCount: bucket.length,
    })
  }
  return results
}

export function toggleItemCheck(item: ConcreteListItem): ConcreteListItem {
  if (item.status === 'planned') {
    return {
      ...item,
      status: 'in_cart',
      cartQty: Math.max(1, item.plannedQty),
    }
  }
  if (item.status === 'in_cart') {
    if (item.plannedQty > 0) {
      return {
        ...item,
        status: 'planned',
        cartQty: 0,
      }
    }
    return {
      ...item,
      status: 'discarded',
      cartQty: 0,
    }
  }
  // discarded -> planned
  return {
    ...item,
    status: 'planned',
    cartQty: 0,
  }
}

export function discardItem(item: ListItem): ListItem {
  return {
    ...item,
    status: 'discarded',
    cartQty: 0,
  }
}

export function restoreItem(item: ListItem): ListItem {
  return {
    ...item,
    status: 'planned',
    cartQty: 0,
  }
}

export function createPlannedProductItem(params: {
  product: Product
  storeId: string
  recipient: Recipient
  qty: number
  listState: ListState
  id?: string
}): ConcreteListItem {
  const { product, storeId, recipient, qty, listState, id } = params
  const price = product.pricesByStore[storeId]?.priceMinor ?? null
  const safeQty = Math.max(1, Math.round(qty))
  const inCartDirectly = listState === 'in_progress'
  return {
    id: id ?? createId(),
    kind: 'product',
    productId: product.id,
    groupId: null,
    plannedGroupId: null,
    recipientId: recipient.id,
    status: inCartDirectly ? 'in_cart' : 'planned',
    plannedQty: inCartDirectly ? 0 : safeQty,
    cartQty: inCartDirectly ? safeQty : 0,
    unitPriceMinor: price,
    includeInStock: recipient.affectsStock,
    nameSnapshot: product.name,
    unitKindSnapshot: product.unitKind,
  }
}

export function createPlannedGroupItem(params: {
  group: ProductGroup
  storeId: string
  products: Product[]
  recipient: Recipient
  qty: number
  id?: string
}): GroupPlaceholderListItem {
  const { group, storeId, products, recipient, qty, id } = params
  const memberPrices = products
    .filter((p) => !p.archived && p.groupId === group.id && p.pricesByStore[storeId] !== undefined)
    .map((p) => p.pricesByStore[storeId].priceMinor)
  const estimate = memberPrices.length > 0 ? memberPrices[0] : null
  return {
    id: id ?? createId(),
    kind: 'group',
    productId: null,
    groupId: group.id,
    plannedGroupId: null,
    recipientId: recipient.id,
    status: 'planned',
    plannedQty: Math.max(1, Math.round(qty)),
    cartQty: 0,
    unitPriceMinor: estimate,
    includeInStock: false,
    nameSnapshot: group.name,
    unitKindSnapshot: group.unitKind,
  }
}

/**
 * Adds a concrete product variant to fulfill a planned ProductGroup placeholder.
 * Preserves plannedGroupId and reduces/removes the placeholder row when fulfilled.
 */
export function fulfillGroupPlaceholder(params: {
  items: ListItem[]
  placeholderId: string
  product: Product
  storeId: string
  qty: number
  includeInStock: boolean
  newItemId?: string
}): ListItem[] {
  const { items, placeholderId, product, storeId, qty, includeInStock, newItemId } = params
  const placeholder = items.find(
    (i): i is GroupPlaceholderListItem => i.id === placeholderId && i.kind === 'group',
  )
  if (!placeholder) return items

  const safeQty = Math.max(1, Math.round(qty))
  const price = product.pricesByStore[storeId]?.priceMinor ?? null

  const existingConcrete = items.find(
    (i): i is ConcreteListItem =>
      i.kind === 'product' &&
      i.status !== 'discarded' &&
      i.productId === product.id &&
      i.recipientId === placeholder.recipientId,
  )

  let nextItems: ListItem[]
  if (existingConcrete) {
    nextItems = items.map((item) => {
      if (item.id !== existingConcrete.id || item.kind !== 'product') return item
      return {
        ...item,
        status: 'in_cart',
        cartQty: item.cartQty + safeQty,
        plannedGroupId: item.plannedGroupId ?? placeholder.groupId,
        unitPriceMinor: item.unitPriceMinor ?? price,
      }
    })
  } else {
    const newItem: ConcreteListItem = {
      id: newItemId ?? createId(),
      kind: 'product',
      productId: product.id,
      groupId: null,
      plannedGroupId: placeholder.groupId,
      recipientId: placeholder.recipientId,
      status: 'in_cart',
      plannedQty: 0,
      cartQty: safeQty,
      unitPriceMinor: price,
      includeInStock,
      nameSnapshot: product.name,
      unitKindSnapshot: product.unitKind,
    }
    nextItems = [...items, newItem]
  }

  const remaining = placeholder.plannedQty - safeQty
  if (remaining <= 0) {
    return nextItems.filter((item) => item.id !== placeholder.id)
  }
  return nextItems.map((item) =>
    item.id === placeholder.id && item.kind === 'group'
      ? { ...item, plannedQty: remaining }
      : item,
  )
}

export function finishList(
  list: StoreList,
  stockDecisions: Record<string, boolean>,
  finishedAt: string,
): StoreList {
  return {
    ...list,
    state: 'finished',
    finishedAt,
    updatedAt: finishedAt,
    items: list.items.map((item) => {
      if (item.kind !== 'product' || item.status !== 'in_cart') return item
      const include = stockDecisions[item.id] ?? item.includeInStock
      return {
        ...item,
        includeInStock: include,
      }
    }),
  }
}

export function computeTripTotals(lists: StoreList[]): {
  inCartMinor: number
  estimatedTotalMinor: number
  missingPriceCount: number
  byRecipient: RecipientSubtotal[]
} {
  let inCartMinor = 0
  let estimatedTotalMinor = 0
  let missingPriceCount = 0
  const recipientMap = new Map<string, RecipientSubtotal>()

  for (const list of lists) {
    if (list.archived) continue
    const totals = computeListTotals(list.state, list.items)
    inCartMinor += totals.inCartMinor
    estimatedTotalMinor += totals.estimatedTotalMinor
    missingPriceCount += totals.missingPriceCount

    for (const sub of computeRecipientSubtotals(list.state, list.items)) {
      const prev = recipientMap.get(sub.recipientId)
      if (prev) {
        prev.inCartMinor += sub.inCartMinor
        prev.estimatedTotalMinor += sub.estimatedTotalMinor
        prev.missingPriceCount += sub.missingPriceCount
        prev.itemCount += sub.itemCount
      } else {
        recipientMap.set(sub.recipientId, { ...sub })
      }
    }
  }

  return {
    inCartMinor,
    estimatedTotalMinor,
    missingPriceCount,
    byRecipient: Array.from(recipientMap.values()),
  }
}
