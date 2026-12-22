import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ChevronDown,
  ChevronRight,
  History,
  Layers,
  Minus,
  Package,
  PackagePlus,
  Plus,
  Slash,
} from 'lucide-react'
import {
  computeGroupStock,
  computeProductTimeline,
  computeRestockSuggestions,
  defaultQtyStep,
  todayIsoDate,
  type Product,
  type ProductGroup,
  type RestockSuggestion,
} from '../domain'
import { Modal } from '../components/Modal'
import { QtyInput } from '../components/QtyInput'
import { formatDateTime, formatQuantity, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export function InventoryView() {
  const navigate = useNavigate()
  const data = useAppStore((s) => s.data)
  const dict = getDict(data.settings.locale)

  const consumeProduct = useAppStore((s) => s.consumeProduct)
  const adjustProductStock = useAppStore((s) => s.adjustProductStock)
  const markProductOutOfStock = useAppStore((s) => s.markProductOutOfStock)
  const markGroupOutOfStock = useAppStore((s) => s.markGroupOutOfStock)
  const updateProduct = useAppStore((s) => s.updateProduct)
  const addProductToList = useAppStore((s) => s.addProductToList)
  const addGroupToList = useAppStore((s) => s.addGroupToList)
  const createList = useAppStore((s) => s.createList)
  const createStore = useAppStore((s) => s.createStore)

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  const [historyTarget, setHistoryTarget] = useState<
    | { kind: 'product'; product: Product }
    | { kind: 'group'; group: ProductGroup }
    | null
  >(null)
  const [initialModalOpen, setInitialModalOpen] = useState(false)
  const [initialProductId, setInitialProductId] = useState('')
  const [initialQty, setInitialQty] = useState(1)
  const [sendModal, setSendModal] = useState<RestockSuggestion | null>(null)
  const [newListStoreName, setNewListStoreName] = useState('')

  const activeProducts = useMemo(() => data.products.filter((p) => !p.archived), [data.products])
  const activeGroups = useMemo(() => data.productGroups.filter((g) => !g.archived), [data.productGroups])
  const plannedLists = useMemo(
    () => data.lists.filter((l) => !l.archived && l.state !== 'finished'),
    [data.lists],
  )

  const suggestions = useMemo(
    () =>
      computeRestockSuggestions({
        products: data.products,
        groups: data.productGroups,
        lists: data.lists,
        events: data.inventoryEvents,
      }),
    [data.products, data.productGroups, data.lists, data.inventoryEvents],
  )

  const standaloneInStock = useMemo(() => {
    return activeProducts
      .filter((p) => p.groupId === null)
      .map((product) => ({
        product,
        result: computeProductTimeline(product.id, data.lists, data.inventoryEvents),
      }))
      .filter(({ result }) => result.stock > 0)
      .sort((a, b) => a.product.name.localeCompare(b.product.name))
  }, [activeProducts, data.lists, data.inventoryEvents])

  const groupsInStock = useMemo(() => {
    return activeGroups
      .map((group) => ({
        group,
        result: computeGroupStock(group, data.products, data.lists, data.inventoryEvents),
      }))
      .filter(({ result }) => result.stock > 0)
      .sort((a, b) => a.group.name.localeCompare(b.group.name))
  }, [activeGroups, data.products, data.lists, data.inventoryEvents])

  const storeName = (id: string) => data.stores.find((s) => s.id === id)?.name ?? '—'

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleSendToList = (listId: string, suggestion: RestockSuggestion) => {
    if (suggestion.kind === 'product') {
      addProductToList({ listId, productId: suggestion.id })
    } else {
      addGroupToList({ listId, groupId: suggestion.id })
    }
    setSendModal(null)
    navigate(`/lists/${listId}`)
  }

  const renderProductControls = (product: Product, stock: number) => {
    const step = defaultQtyStep(product.unitKind)
    return (
      <div className="flex items-center gap-1.5 flex-wrap justify-end">
        <button
          type="button"
          aria-label="-"
          onClick={() =>
            consumeProduct(
              product.id,
              step,
              interpolate(dict.inventory.consumeToast, { name: product.name }),
            )
          }
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface hover:bg-surface-muted"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <QtyInput
          value={stock}
          unitKind={product.unitKind}
          min={0}
          ariaLabel={dict.inventory.setStock}
          onCommit={(q) =>
            adjustProductStock(
              product.id,
              'set',
              q,
              undefined,
              interpolate(dict.inventory.adjustToast, { name: product.name }),
            )
          }
        />
        <button
          type="button"
          aria-label="+"
          onClick={() =>
            adjustProductStock(
              product.id,
              'delta',
              step,
              undefined,
              interpolate(dict.inventory.adjustToast, { name: product.name }),
            )
          }
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface hover:bg-surface-muted"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            markProductOutOfStock(
              product.id,
              interpolate(dict.inventory.outOfStockToast, { name: product.name }),
            )
          }
          className="rounded-lg border border-accent/60 bg-accent-light px-2.5 py-1 text-xs font-medium text-warning hover:bg-accent/30"
        >
          {dict.inventory.markOutOfStock}
        </button>
        <button
          type="button"
          aria-label={dict.inventory.history}
          onClick={() => setHistoryTarget({ kind: 'product', product })}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-text"
        >
          <History className="h-4 w-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-xl font-bold text-text">{dict.inventory.title}</h1>
        <button
          type="button"
          onClick={() => {
            setInitialProductId(activeProducts[0]?.id ?? '')
            setInitialQty(1)
            setInitialModalOpen(true)
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-hover"
        >
          <PackagePlus className="h-4 w-4" />
          {dict.inventory.addInitialStock}
        </button>
      </div>

      {/* Restock suggestions */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-warning">{dict.inventory.restockSection}</h2>
        {suggestions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface p-6 text-center text-sm text-text-muted">
            {dict.inventory.noSuggestions}
          </div>
        ) : (
          <div className="divide-y divide-border rounded-2xl border border-accent/40 bg-surface shadow-sm">
            {suggestions.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-2 p-3.5">
                <div className="flex items-center gap-2 min-w-0">
                  {s.kind === 'group' ? (
                    <Layers className="h-4 w-4 shrink-0 text-info" />
                  ) : (
                    <Package className="h-4 w-4 shrink-0 text-warning" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="truncate text-sm font-medium text-text">{s.name}</span>
                      {s.onActiveList && (
                        <span className="rounded-full bg-primary-light px-2 py-0.5 text-[10px] font-semibold text-primary">
                          {dict.inventory.onActiveList}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSendModal(s)}
                    className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-white hover:bg-primary-hover"
                  >
                    {dict.inventory.sendToList}
                  </button>
                  {s.kind === 'product' && (
                    <button
                      type="button"
                      title={dict.inventory.silenceSuggestion}
                      aria-label={dict.inventory.silenceSuggestion}
                      onClick={() => updateProduct(s.id, { trackSuggestions: false })}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-text-muted hover:bg-surface-muted"
                    >
                      <Slash className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* In stock */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-text">{dict.inventory.inStockSection}</h2>
        {standaloneInStock.length === 0 && groupsInStock.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface p-6 text-center text-sm text-text-muted">
            {dict.inventory.noStock}
          </div>
        ) : (
          <div className="space-y-3">
            {groupsInStock.map(({ group, result }) => {
              const expanded = Boolean(expandedGroups[group.id])
              return (
                <div
                  key={group.id}
                  className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm"
                >
                  <div className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="flex items-center gap-2 text-left min-w-0"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-text-muted" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-text-muted" />
                      )}
                      <Layers className="h-4 w-4 shrink-0 text-info" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-text truncate">{group.name}</div>
                        <div className="text-xs text-text-muted">
                          {formatQuantity(result.stock, result.unitKind)} ·{' '}
                          {interpolate(dict.inventory.variantsCount, {
                            count: result.variants.filter((v) => v.result.stock > 0).length,
                          })}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          markGroupOutOfStock(
                            group.id,
                            interpolate(dict.inventory.outOfStockToast, { name: group.name }),
                          )
                        }
                        className="rounded-lg border border-accent/60 bg-accent-light px-2.5 py-1 text-xs font-medium text-warning hover:bg-accent/30"
                      >
                        {dict.inventory.markGroupOutOfStock}
                      </button>
                      <button
                        type="button"
                        aria-label={dict.inventory.history}
                        onClick={() => setHistoryTarget({ kind: 'group', group })}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                      >
                        <History className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {expanded && (
                    <div className="divide-y divide-border border-t border-border bg-surface-muted/30">
                      {result.variants.map(({ product, result: varRes }) => (
                        <div
                          key={product.id}
                          className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-text truncate">{product.name}</div>
                            <div className="text-xs text-text-muted">
                              {formatQuantity(varRes.stock, product.unitKind)}
                            </div>
                          </div>
                          {renderProductControls(product, varRes.stock)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}

            {standaloneInStock.length > 0 && (
              <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
                {standaloneInStock.map(({ product, result }) => (
                  <div
                    key={product.id}
                    className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Package className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-text truncate">{product.name}</div>
                        <div className="text-xs text-text-muted">
                          {formatQuantity(result.stock, product.unitKind)}
                        </div>
                      </div>
                    </div>
                    {renderProductControls(product, result.stock)}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Initial stock modal */}
      <Modal
        open={initialModalOpen}
        title={dict.inventory.initialModalTitle}
        closeLabel={dict.common.close}
        onClose={() => setInitialModalOpen(false)}
      >
        {activeProducts.length === 0 ? (
          <div className="space-y-3 text-center py-4">
            <p className="text-sm text-text-muted">{dict.inventory.noProductsYet}</p>
            <Link to="/catalog" className="inline-block rounded-xl bg-primary px-4 py-2 text-sm text-white">
              {dict.nav.catalog}
            </Link>
          </div>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              const product = activeProducts.find((p) => p.id === initialProductId)
              if (!product) return
              adjustProductStock(
                product.id,
                'set',
                initialQty,
                dict.inventory.initialModalTitle,
                interpolate(dict.inventory.adjustToast, { name: product.name }),
              )
              setInitialModalOpen(false)
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-text-muted">
                {dict.inventory.selectProduct}
              </label>
              <select
                value={initialProductId}
                onChange={(e) => setInitialProductId(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.unitKind === 'weight' ? 'g' : dict.common.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-text-muted">
                {dict.common.quantity}
              </label>
              <input
                type="number"
                min={0}
                value={initialQty}
                onChange={(e) => setInitialQty(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInitialModalOpen(false)}
                className="rounded-xl border border-border px-4 py-2 text-sm"
              >
                {dict.common.cancel}
              </button>
              <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white">
                {dict.common.save}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Send restock suggestion to list modal */}
      <Modal
        open={sendModal !== null}
        title={sendModal ? interpolate(dict.inventory.pickListTitle, { name: sendModal.name }) : ''}
        closeLabel={dict.common.close}
        onClose={() => setSendModal(null)}
      >
        {sendModal && (
          <div className="space-y-3">
            {plannedLists.length > 0 ? (
              <div className="divide-y divide-border rounded-xl border border-border">
                {plannedLists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => handleSendToList(list.id, sendModal)}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-surface-muted"
                  >
                    <span className="font-medium">{storeName(list.storeId)}</span>
                    <span className="text-xs text-text-muted">
                      {list.date} · {dict.listState[list.state]}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-text-muted">{dict.inventory.noActiveLists}</p>
            )}

            <form
              className="space-y-2 border-t border-border pt-3"
              onSubmit={(e) => {
                e.preventDefault()
                const trimmed = newListStoreName.trim()
                if (!trimmed) return
                const existingStore = data.stores.find(
                  (s) => !s.archived && s.name.toLowerCase() === trimmed.toLowerCase(),
                )
                const storeId = existingStore ? existingStore.id : createStore(trimmed)
                const listId = createList({ storeId, date: todayIsoDate() })
                setNewListStoreName('')
                handleSendToList(listId, sendModal)
              }}
            >
              <div className="text-xs font-semibold text-text">{dict.inventory.newListForSuggestion}</div>
              <input
                value={newListStoreName}
                onChange={(e) => setNewListStoreName(e.target.value)}
                placeholder={dict.home.storePlaceholder}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
              <button type="submit" className="w-full rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white">
                {dict.common.create}
              </button>
            </form>
          </div>
        )}
      </Modal>

      {/* Activity history modal */}
      <Modal
        open={historyTarget !== null}
        title={
          historyTarget
            ? interpolate(dict.inventory.historyTitle, {
                name: historyTarget.kind === 'product' ? historyTarget.product.name : historyTarget.group.name,
              })
            : ''
        }
        closeLabel={dict.common.close}
        onClose={() => setHistoryTarget(null)}
      >
        {historyTarget && (() => {
          const entries =
            historyTarget.kind === 'product'
              ? computeProductTimeline(historyTarget.product.id, data.lists, data.inventoryEvents).timeline.map(
                  (e) => ({ ...e, label: historyTarget.product.name, unitKind: historyTarget.product.unitKind }),
                )
              : computeGroupStock(historyTarget.group, data.products, data.lists, data.inventoryEvents)
                  .variants.flatMap((v) =>
                    v.result.timeline.map((e) => ({ ...e, label: v.product.name, unitKind: v.product.unitKind })),
                  )
                  .sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a.seq - b.seq))

          if (entries.length === 0) {
            return <p className="text-sm text-text-muted py-4 text-center">{dict.common.empty}</p>
          }

          return (
            <div className="divide-y divide-border">
              {[...entries].reverse().map((entry) => {
                const eventLabel =
                  entry.type === 'purchase'
                    ? dict.inventory.eventPurchase
                    : entry.type === 'consume'
                      ? dict.inventory.eventConsume
                      : entry.type === 'adjust'
                        ? dict.inventory.eventAdjust
                        : dict.inventory.eventStocktake
                const qtyText = formatQuantity(entry.quantity, entry.unitKind)
                return (
                  <div key={entry.id} className="flex items-start justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium text-text">
                        {eventLabel} · {entry.type === 'consume' ? `-${qtyText}` : entry.type === 'purchase' ? `+${qtyText}` : qtyText}
                      </div>
                      <div className="text-xs text-text-muted">
                        {historyTarget.kind === 'group' ? `${entry.label} · ` : ''}
                        {formatDateTime(entry.timestamp, data.settings.locale)}
                      </div>
                      {entry.listId && (
                        <Link
                          to={`/lists/${entry.listId}`}
                          onClick={() => setHistoryTarget(null)}
                          className="text-xs text-primary underline"
                        >
                          {storeName(data.lists.find((l) => l.id === entry.listId)?.storeId ?? '')}
                        </Link>
                      )}
                    </div>
                    <div className="shrink-0 text-right text-xs font-medium text-text-muted">
                      {interpolate(dict.inventory.balanceAfter, {
                        balance: formatQuantity(entry.balanceAfter, entry.unitKind),
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}
      </Modal>
    </div>
  )
}
