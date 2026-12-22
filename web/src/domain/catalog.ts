import type { ArchiveResult, Product, ProductGroup, Recipient } from './types'

/**
 * Normalizes text for accent-insensitive search (Spanish friendly).
 */
export function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function isVariableWeightBarcode(barcode: string): boolean {
  return /^2\d{12}$/.test(barcode.trim())
}

export type CatalogSearchHit =
  | {
      kind: 'product'
      id: string
      name: string
      unitKind: Product['unitKind']
      hasStorePrice: boolean
      storePriceMinor: number | null
      groupId: string | null
    }
  | {
      kind: 'group'
      id: string
      name: string
      unitKind: ProductGroup['unitKind']
      hasStorePrice: boolean
      storePriceMinor: number | null
      groupId: string
    }

export function searchCatalog(params: {
  query: string
  storeId: string
  storeOnly: boolean
  products: Product[]
  groups: ProductGroup[]
}): CatalogSearchHit[] {
  const { query, storeId, storeOnly, products, groups } = params
  const normQuery = normalizeSearch(query)

  const hits: CatalogSearchHit[] = []

  for (const product of products) {
    if (product.archived) continue
    const storePrice = product.pricesByStore[storeId]
    const hasStorePrice = storePrice !== undefined
    if (storeOnly && !hasStorePrice) continue

    if (normQuery) {
      const nameMatch = normalizeSearch(product.name).includes(normQuery)
      const barcodeMatch = product.barcodes.some((b) => normalizeSearch(b).includes(normQuery))
      if (!nameMatch && !barcodeMatch) continue
    }

    hits.push({
      kind: 'product',
      id: product.id,
      name: product.name,
      unitKind: product.unitKind,
      hasStorePrice,
      storePriceMinor: hasStorePrice ? storePrice.priceMinor : null,
      groupId: product.groupId,
    })
  }

  for (const group of groups) {
    if (group.archived) continue
    const memberPrices = products
      .filter((p) => !p.archived && p.groupId === group.id && p.pricesByStore[storeId] !== undefined)
      .map((p) => p.pricesByStore[storeId].priceMinor)
    const hasStorePrice = memberPrices.length > 0
    if (storeOnly && !hasStorePrice) continue

    if (normQuery && !normalizeSearch(group.name).includes(normQuery)) continue

    hits.push({
      kind: 'group',
      id: group.id,
      name: group.name,
      unitKind: group.unitKind,
      hasStorePrice,
      storePriceMinor: hasStorePrice ? memberPrices[0] : null,
      groupId: group.id,
    })
  }

  hits.sort((a, b) => {
    if (a.hasStorePrice !== b.hasStorePrice) return a.hasStorePrice ? -1 : 1
    const nameCmp = normalizeSearch(a.name).localeCompare(normalizeSearch(b.name))
    if (nameCmp !== 0) return nameCmp
    return a.id.localeCompare(b.id)
  })

  return hits
}

export function canArchiveRecipient(recipients: Recipient[], targetId: string): ArchiveResult {
  const target = recipients.find((r) => r.id === targetId)
  if (!target) return { ok: false, code: 'not_found' }
  if (target.isDefault) return { ok: false, code: 'cannot_archive_default_recipient' }
  return { ok: true }
}

export function promoteDefaultRecipient(
  recipients: Recipient[],
  newDefaultId: string,
  timestamp: string,
): Recipient[] {
  const target = recipients.find((r) => r.id === newDefaultId && !r.archived)
  if (!target) return recipients
  return recipients.map((r) => ({
    ...r,
    isDefault: r.id === newDefaultId,
    updatedAt: r.id === newDefaultId || r.isDefault ? timestamp : r.updatedAt,
  }))
}

export function getDefaultRecipient(recipients: Recipient[]): Recipient | undefined {
  return recipients.find((r) => r.isDefault && !r.archived) ?? recipients.find((r) => !r.archived)
}

export function findBarcodeOwner(
  products: Product[],
  barcode: string,
  excludeProductId?: string,
): Product | undefined {
  const trimmed = barcode.trim()
  if (!trimmed) return undefined
  return products.find((p) => p.id !== excludeProductId && p.barcodes.includes(trimmed))
}
