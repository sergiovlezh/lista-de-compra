import { describe, expect, it } from 'vitest'
import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import schema from '../../spec/schema.json'
import testVectors from '../../spec/test-vectors.json'
import {
  applyExportBundle,
  buildExportBundle,
  canArchiveRecipient,
  computeLineTotalMinor,
  computeListTotals,
  computeProductTimeline,
  computeRecipientSubtotals,
  computeRestockSuggestions,
  isListBehindStocktake,
  parseExportBundle,
  resolveScan,
  searchCatalog,
  toggleItemCheck,
} from '../src/domain'
import type {
  ConcreteListItem,
  InventoryEvent,
  ListItem,
  ListState,
  Product,
  ProductGroup,
  Recipient,
  StoreList,
} from '../src/domain'
import { createInitialState } from '../src/storage/seed'

const ajv = new Ajv2020({ allErrors: true, strict: false })
addFormats(ajv)
const validateAppState = ajv.compile(schema)
const validateExportBundle = ajv.compile({
  $ref: `${schema.$id}#/$defs/ExportBundleV2`,
  $defs: schema.$defs,
})

describe('spec/schema.json validation', () => {
  it('validates fresh initial seed state', () => {
    const state = createInitialState('es')
    const ok = validateAppState(state)
    expect(ok, JSON.stringify(validateAppState.errors)).toBe(true)
  })

  it('rejects ProductGroup placeholder with status in_cart', () => {
    const state = createInitialState('es')
    state.lists.push({
      id: 'l1',
      storeId: 's1',
      tripId: null,
      date: '2026-12-21',
      note: '',
      state: 'in_progress',
      finishedAt: null,
      archived: false,
      createdAt: '2026-12-21T10:00:00.000Z',
      updatedAt: '2026-12-21T10:00:00.000Z',
      items: [
        {
          id: 'ig',
          kind: 'group',
          productId: null,
          groupId: 'g1',
          plannedGroupId: null,
          recipientId: state.recipients[0].id,
          status: 'in_cart' as unknown as 'planned',
          plannedQty: 1,
          cartQty: 0,
          unitPriceMinor: null,
          includeInStock: false,
          nameSnapshot: 'Leche',
          unitKindSnapshot: 'unit',
        },
      ],
    })
    expect(validateAppState(state)).toBe(false)
  })

  it('validates selective ExportBundleV2', () => {
    const state = createInitialState('es')
    const bundle = buildExportBundle(state, ['settings_entities'], '2026-12-21T10:00:00.000Z')
    const ok = validateExportBundle(bundle)
    expect(ok, JSON.stringify(validateExportBundle.errors)).toBe(true)
  })
})

describe('spec/test-vectors.json conformance', () => {
  for (const vec of testVectors.vectors) {
    it(`${vec.id}: ${vec.description}`, () => {
      if (vec.module === 'money') {
        const input = vec.input as { unitKind: 'unit' | 'weight'; qty: number; unitPriceMinor: number | null }
        expect(computeLineTotalMinor(input.unitKind, input.qty, input.unitPriceMinor)).toBe(vec.expected)
        return
      }

      if (vec.module === 'list') {
        if (vec.op === 'computeListTotals') {
          const input = vec.input as { state: ListState; items: ListItem[] }
          expect(computeListTotals(input.state, input.items)).toEqual(vec.expected)
        } else if (vec.op === 'toggleItemCheck') {
          const input = vec.input as { item: ConcreteListItem }
          const next = toggleItemCheck(input.item)
          const exp = vec.expected as { status: string; cartQty: number }
          expect({ status: next.status, cartQty: next.cartQty }).toEqual(exp)
        } else if (vec.op === 'computeRecipientSubtotals') {
          const input = vec.input as { state: ListState; items: ListItem[] }
          expect(computeRecipientSubtotals(input.state, input.items)).toEqual(vec.expected)
        }
        return
      }

      if (vec.module === 'scan') {
        if (vec.op === 'multiScanGroup') {
          const input = vec.input as {
            storeId: string
            defaultRecipientId: string
            barcodes: string[]
            products: Product[]
            items: ListItem[]
          }
          let items = input.items
          for (const barcode of input.barcodes) {
            const res = resolveScan({
              barcode,
              storeId: input.storeId,
              defaultRecipientId: input.defaultRecipientId,
              products: input.products,
              items,
            })
            expect(res.kind).toBe('materialized_group')
            if (res.kind === 'materialized_group') {
              items = res.items
            }
          }
          const exp = vec.expected as {
            placeholderRemaining: number
            concreteCount: number
            concreteProductIds: string[]
            allHavePlannedGroupId: string
            allInCart: boolean
          }
          const placeholders = items.filter((i) => i.kind === 'group')
          const concrete = items.filter((i): i is ConcreteListItem => i.kind === 'product')
          expect(placeholders.reduce((sum, p) => sum + p.plannedQty, 0)).toBe(exp.placeholderRemaining)
          expect(concrete).toHaveLength(exp.concreteCount)
          expect(concrete.map((c) => c.productId)).toEqual(exp.concreteProductIds)
          expect(concrete.every((c) => c.plannedGroupId === exp.allHavePlannedGroupId)).toBe(true)
          expect(concrete.every((c) => c.status === 'in_cart')).toBe(exp.allInCart)
        } else {
          const input = vec.input as {
            barcode: string
            storeId: string
            defaultRecipientId: string
            products: Product[]
            items: ListItem[]
          }
          const res = resolveScan(input)
          const exp = vec.expected as Record<string, unknown>
          for (const [k, v] of Object.entries(exp)) {
            expect((res as Record<string, unknown>)[k]).toEqual(v)
          }
        }
        return
      }

      if (vec.module === 'catalog') {
        const input = vec.input as {
          query: string
          storeId: string
          storeOnly: boolean
          products: Product[]
          groups: ProductGroup[]
        }
        const hits = searchCatalog(input)
        expect(hits.map((h) => h.id)).toEqual((vec as { expectedIds: string[] }).expectedIds)
        return
      }

      if (vec.module === 'inventory') {
        const input = vec.input as {
          productId: string
          checkListFinishedAt?: string
          lists: StoreList[]
          events: InventoryEvent[]
        }
        const result = computeProductTimeline(input.productId, input.lists, input.events)
        const exp = vec.expected as { stock: number; tracked: boolean; behindStocktake?: boolean }
        expect(result.stock).toBe(exp.stock)
        expect(result.tracked).toBe(exp.tracked)
        if (exp.behindStocktake !== undefined) {
          expect(isListBehindStocktake(input.checkListFinishedAt ?? null, result.latestStocktake)).toBe(
            exp.behindStocktake,
          )
        }
        return
      }

      if (vec.module === 'suggestions') {
        const input = vec.input as {
          products: Product[]
          groups: ProductGroup[]
          lists: StoreList[]
          events: InventoryEvent[]
        }
        const suggestions = computeRestockSuggestions(input)
        expect(suggestions.map((s) => s.key)).toEqual((vec as { expectedKeys: string[] }).expectedKeys)
        const expectedActive = (vec as { expectedOnActiveList?: Record<string, boolean> }).expectedOnActiveList
        if (expectedActive) {
          for (const [key, flag] of Object.entries(expectedActive)) {
            expect(suggestions.find((s) => s.key === key)?.onActiveList).toBe(flag)
          }
        }
        return
      }

      if (vec.module === 'archive') {
        const input = vec.input as { recipients: Recipient[]; targetId: string }
        expect(canArchiveRecipient(input.recipients, input.targetId)).toEqual(vec.expected)
        return
      }

      if (vec.module === 'export') {
        if (vec.id === 'export-01') {
          expect(parseExportBundle(vec.input)).toEqual(vec.expected)
        } else if (vec.id === 'export-02') {
          const state = createInitialState('es')
          const bundle = buildExportBundle(state, ['settings_entities'], '2026-12-21T10:00:00.000Z')
          for (const k of (vec as { expectedHasKeys: string[] }).expectedHasKeys) {
            expect(k in bundle).toBe(true)
          }
          for (const k of (vec as { expectedOmitsKeys: string[] }).expectedOmitsKeys) {
            expect(k in bundle).toBe(false)
          }
          const applied = applyExportBundle(createInitialState('en'), bundle, ['settings_entities'], 'replace')
          expect(applied.settings.locale).toBe('es')
        }
      }
    })
  }
})
