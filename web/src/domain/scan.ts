import { isVariableWeightBarcode } from './catalog'
import { fulfillGroupPlaceholder } from './list'
import { defaultScanStep } from './money'
import type {
  ConcreteListItem,
  GroupPlaceholderListItem,
  ListItem,
  Product,
  Recipient,
} from './types'
import { createId } from './types'

export type ScanResolution =
  | { kind: 'unknown_barcode'; barcode: string; isVariableWeight: boolean }
  | { kind: 'archived_product'; productId: string }
  | { kind: 'disambiguate_recipient'; productId: string; candidateItemIds: string[] }
  | {
      kind: 'incremented_product'
      itemId: string
      newCartQty: number
      newStatus: 'in_cart'
      items: ListItem[]
    }
  | {
      kind: 'materialized_group'
      groupId: string
      productId: string
      items: ListItem[]
    }
  | {
      kind: 'added_product'
      productId: string
      itemId: string
      newCartQty: number
      newPlannedQty: 0
      items: ListItem[]
    }

export function resolveScan(params: {
  barcode: string
  storeId: string
  defaultRecipientId: string
  preferredRecipientId?: string
  products: Product[]
  recipients?: Recipient[]
  items: ListItem[]
  qtyStep?: number
  newItemId?: string
}): ScanResolution {
  const {
    barcode,
    storeId,
    defaultRecipientId,
    preferredRecipientId,
    products,
    recipients = [],
    items,
    qtyStep,
    newItemId,
  } = params
  const trimmed = barcode.trim()

  const product = products.find((p) => p.barcodes.includes(trimmed))
  if (!product) {
    return {
      kind: 'unknown_barcode',
      barcode: trimmed,
      isVariableWeight: isVariableWeightBarcode(trimmed),
    }
  }

  if (product.archived) {
    return { kind: 'archived_product', productId: product.id }
  }

  const step = qtyStep ?? defaultScanStep(product.unitKind)
  const storePrice = product.pricesByStore[storeId]?.priceMinor ?? null

  // Step 2: Check active concrete rows for this productId
  const concreteMatches = items.filter(
    (i): i is ConcreteListItem =>
      i.kind === 'product' && i.status !== 'discarded' && i.productId === product.id,
  )

  if (concreteMatches.length > 0) {
    let target: ConcreteListItem | undefined
    if (concreteMatches.length === 1) {
      target = concreteMatches[0]
    } else if (preferredRecipientId) {
      target = concreteMatches.find((m) => m.recipientId === preferredRecipientId)
    }

    if (!target) {
      return {
        kind: 'disambiguate_recipient',
        productId: product.id,
        candidateItemIds: concreteMatches.map((m) => m.id),
      }
    }

    const newCartQty = target.cartQty + step
    const nextItems = items.map((item) =>
      item.id === target.id && item.kind === 'product'
        ? {
            ...item,
            status: 'in_cart' as const,
            cartQty: newCartQty,
            unitPriceMinor: item.unitPriceMinor ?? storePrice,
          }
        : item,
    )

    return {
      kind: 'incremented_product',
      itemId: target.id,
      newCartQty,
      newStatus: 'in_cart',
      items: nextItems,
    }
  }

  // Step 3: Check open ProductGroup placeholders matching product.groupId
  if (product.groupId) {
    const groupMatches = items.filter(
      (i): i is GroupPlaceholderListItem =>
        i.kind === 'group' &&
        i.status === 'planned' &&
        i.plannedQty > 0 &&
        i.groupId === product.groupId,
    )

    if (groupMatches.length > 0) {
      let placeholder: GroupPlaceholderListItem | undefined
      if (groupMatches.length === 1) {
        placeholder = groupMatches[0]
      } else if (preferredRecipientId) {
        placeholder = groupMatches.find((m) => m.recipientId === preferredRecipientId)
      }

      if (!placeholder) {
        return {
          kind: 'disambiguate_recipient',
          productId: product.id,
          candidateItemIds: groupMatches.map((m) => m.id),
        }
      }

      const recipient = recipients.find((r) => r.id === placeholder.recipientId)
      const includeInStock = recipient ? recipient.affectsStock : true
      const nextItems = fulfillGroupPlaceholder({
        items,
        placeholderId: placeholder.id,
        product,
        storeId,
        qty: step,
        includeInStock,
        newItemId,
      })

      return {
        kind: 'materialized_group',
        groupId: product.groupId,
        productId: product.id,
        items: nextItems,
      }
    }
  }

  // Step 4: Add unplanned concrete row
  const targetRecipientId = preferredRecipientId ?? defaultRecipientId
  const recipient = recipients.find((r) => r.id === targetRecipientId)
  const itemId = newItemId ?? createId()
  const added: ConcreteListItem = {
    id: itemId,
    kind: 'product',
    productId: product.id,
    groupId: null,
    plannedGroupId: null,
    recipientId: targetRecipientId,
    status: 'in_cart',
    plannedQty: 0,
    cartQty: step,
    unitPriceMinor: storePrice,
    includeInStock: recipient ? recipient.affectsStock : true,
    nameSnapshot: product.name,
    unitKindSnapshot: product.unitKind,
  }

  return {
    kind: 'added_product',
    productId: product.id,
    itemId,
    newCartQty: step,
    newPlannedQty: 0,
    items: [...items, added],
  }
}
