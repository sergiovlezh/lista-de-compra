import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Layers,
  Minus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import {
  computeLineTotalMinor,
  computeListTotals,
  computeProductTimeline,
  computeRecipientSubtotals,
  defaultQtyStep,
  getDefaultRecipient,
  isListBehindStocktake,
  type ConcreteListItem,
  type GroupPlaceholderListItem,
  type ListItem,
  type UnitKind,
} from '../domain'
import { BarcodeScanner } from '../components/BarcodeScanner'
import { CatalogAutocomplete } from '../components/CatalogAutocomplete'
import { Modal } from '../components/Modal'
import { PriceInput } from '../components/PriceInput'
import { QtyInput } from '../components/QtyInput'
import { formatMoneyMinor, formatQuantity, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export function ListDetailView() {
  const { listId } = useParams<{ listId: string }>()
  const navigate = useNavigate()
  const data = useAppStore((s) => s.data)
  const dict = getDict(data.settings.locale)
  const currency = data.settings.currency
  const locale = data.settings.locale

  const startList = useAppStore((s) => s.startList)
  const finishList = useAppStore((s) => s.finishList)
  const addProductToList = useAppStore((s) => s.addProductToList)
  const addGroupToList = useAppStore((s) => s.addGroupToList)
  const fulfillGroupWithProduct = useAppStore((s) => s.fulfillGroupWithProduct)
  const toggleListItemCheck = useAppStore((s) => s.toggleListItemCheck)
  const updateListItemQty = useAppStore((s) => s.updateListItemQty)
  const updateListItemMeta = useAppStore((s) => s.updateListItemMeta)
  const discardListItem = useAppStore((s) => s.discardListItem)
  const restoreListItem = useAppStore((s) => s.restoreListItem)
  const scanBarcodeIntoList = useAppStore((s) => s.scanBarcodeIntoList)
  const createProduct = useAppStore((s) => s.createProduct)
  const createProductGroup = useAppStore((s) => s.createProductGroup)
  const setProductArchived = useAppStore((s) => s.setProductArchived)
  const updateListMeta = useAppStore((s) => s.updateListMeta)
  const setListArchived = useAppStore((s) => s.setListArchived)

  const list = data.lists.find((l) => l.id === listId)
  const activeRecipients = useMemo(
    () => data.recipients.filter((r) => !r.archived),
    [data.recipients],
  )
  const defaultRecipient = getDefaultRecipient(data.recipients)

  const [tab, setTab] = useState<'list' | 'recipient'>('list')
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>(defaultRecipient?.id ?? '')
  const [editFinished, setEditFinished] = useState(false)
  const [showDiscarded, setShowDiscarded] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scanBanner, setScanBanner] = useState<string | null>(null)

  // Modals
  const [finishModalOpen, setFinishModalOpen] = useState(false)
  const [stockDecisions, setStockDecisions] = useState<Record<string, boolean>>({})
  const [variantModalItem, setVariantModalItem] = useState<GroupPlaceholderListItem | null>(null)
  const [newVariantName, setNewVariantName] = useState('')
  const [newVariantPrice, setNewVariantPrice] = useState<number | null>(null)
  const [editingItem, setEditingItem] = useState<ListItem | null>(null)
  const [editPriceMinor, setEditPriceMinor] = useState<number | null>(null)
  const [editRecipientId, setEditRecipientId] = useState('')
  const [editIncludeInStock, setEditIncludeInStock] = useState(true)
  const [editUpdateCatalog, setEditUpdateCatalog] = useState(true)
  const [disambiguate, setDisambiguate] = useState<{
    barcode: string
    productId: string
    candidateItemIds: string[]
  } | null>(null)
  const [archivedPrompt, setArchivedPrompt] = useState<{ barcode: string; productId: string } | null>(null)
  const [unknownPrompt, setUnknownPrompt] = useState<{
    barcode: string
    isVariableWeight: boolean
    name: string
    unitKind: UnitKind
    priceMinor: number | null
    groupId: string
    skipBarcodeSave: boolean
  } | null>(null)

  const totals = useMemo(
    () => (list ? computeListTotals(list.state, list.items) : { inCartMinor: 0, estimatedTotalMinor: 0, missingPriceCount: 0 }),
    [list],
  )
  const recipientSubtotals = useMemo(
    () => (list ? computeRecipientSubtotals(list.state, list.items) : []),
    [list],
  )

  const barrierProductIds = useMemo(() => {
    const set = new Set<string>()
    if (!list || list.state !== 'finished' || !list.finishedAt) return set
    for (const item of list.items) {
      if (item.kind !== 'product') continue
      const res = computeProductTimeline(item.productId, data.lists, data.inventoryEvents)
      if (isListBehindStocktake(list.finishedAt, res.latestStocktake)) {
        set.add(item.productId)
      }
    }
    return set
  }, [list, data.lists, data.inventoryEvents])

  if (!list) {
    return (
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-6 text-center">
        <p className="text-sm text-text-muted">{dict.app.notFoundBody}</p>
        <Link to="/lists" className="text-sm font-medium text-primary">
          ← {dict.lists.title}
        </Link>
      </div>
    )
  }

  const effectiveRecipientId =
    activeRecipients.some((r) => r.id === selectedRecipientId)
      ? selectedRecipientId
      : (defaultRecipient?.id ?? activeRecipients[0]?.id ?? '')

  const isReadOnly = list.state === 'finished' && !editFinished
  const storeName = data.stores.find((s) => s.id === list.storeId)?.name ?? '—'
  const recipientName = (id: string) => data.recipients.find((r) => r.id === id)?.name ?? '—'
  const groupName = (id: string) => data.productGroups.find((g) => g.id === id)?.name ?? ''

  const activeItems = list.items.filter((i) => i.status !== 'discarded')
  const discardedItems = list.items.filter((i) => i.status === 'discarded')
  const inCartItems = list.items.filter(
    (i): i is ConcreteListItem => i.kind === 'product' && i.status === 'in_cart',
  )
  const remainingPlannedCount = list.items.filter((i) => i.status === 'planned').length

  const handleBarcode = (barcode: string, preferredRecipientId?: string) => {
    const res = scanBarcodeIntoList({ listId: list.id, barcode, preferredRecipientId })
    if (!res) return
    if (res.kind === 'unknown_barcode') {
      setUnknownPrompt({
        barcode: res.barcode,
        isVariableWeight: res.isVariableWeight,
        name: '',
        unitKind: res.isVariableWeight ? 'weight' : 'unit',
        priceMinor: null,
        groupId: '',
        skipBarcodeSave: res.isVariableWeight,
      })
      return
    }
    if (res.kind === 'archived_product') {
      setArchivedPrompt({ barcode, productId: res.productId })
      return
    }
    if (res.kind === 'disambiguate_recipient') {
      setDisambiguate({ barcode, productId: res.productId, candidateItemIds: res.candidateItemIds })
      return
    }
    if (res.kind === 'incremented_product') {
      const p = data.products.find((pr) => pr.barcodes.includes(barcode.trim()))
      setScanBanner(
        interpolate(dict.detail.incrementedToast, {
          qty: p?.unitKind === 'weight' ? '500 g' : '1',
          name: p?.name ?? barcode,
        }),
      )
    } else if (res.kind === 'materialized_group') {
      const p = data.products.find((pr) => pr.id === res.productId)
      setScanBanner(
        interpolate(dict.detail.materializedToast, {
          name: p?.name ?? barcode,
          group: groupName(res.groupId),
        }),
      )
    } else if (res.kind === 'added_product') {
      const p = data.products.find((pr) => pr.id === res.productId)
      setScanBanner(interpolate(dict.detail.addedToast, { name: p?.name ?? barcode }))
    }
  }

  const openFinishModal = () => {
    const defaults: Record<string, boolean> = {}
    for (const item of inCartItems) {
      const rec = data.recipients.find((r) => r.id === item.recipientId)
      defaults[item.id] = item.plannedGroupId ? (rec?.affectsStock ?? item.includeInStock) : item.includeInStock
    }
    setStockDecisions(defaults)
    setFinishModalOpen(true)
  }

  const openEditItem = (item: ListItem) => {
    setEditingItem(item)
    setEditPriceMinor(item.unitPriceMinor)
    setEditRecipientId(item.recipientId)
    setEditIncludeInStock(item.kind === 'product' ? item.includeInStock : false)
    setEditUpdateCatalog(true)
  }

  const renderItemRow = (item: ListItem) => {
    const qtyForTotal =
      list.state === 'planned'
        ? item.plannedQty
        : item.status === 'in_cart'
          ? item.cartQty
          : item.plannedQty
    const lineTotal = computeLineTotalMinor(item.unitKindSnapshot, qtyForTotal, item.unitPriceMinor)
    const step = defaultQtyStep(item.unitKindSnapshot)
    const isBehindBarrier = item.kind === 'product' && barrierProductIds.has(item.productId)

    return (
      <div
        key={item.id}
        className={`flex flex-col gap-2 p-3.5 ${
          item.status === 'in_cart' ? 'bg-primary-light/25' : 'bg-surface'
        }`}
      >
        <div className="flex items-start gap-3">
          {item.kind === 'product' ? (
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => toggleListItemCheck(list.id, item.id)}
              aria-label={item.status === 'in_cart' ? dict.itemStatus.in_cart : dict.itemStatus.planned}
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                item.status === 'in_cart'
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-surface text-transparent hover:border-primary'
              } disabled:opacity-60`}
            >
              <Check className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setVariantModalItem(item)}
              aria-label={interpolate(dict.detail.pickVariantTitle, { name: item.nameSnapshot })}
              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-info/50 bg-info-light text-info disabled:opacity-60"
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`text-sm font-medium ${
                  item.status === 'in_cart' && list.state !== 'finished'
                    ? 'text-primary'
                    : 'text-text'
                }`}
              >
                {item.nameSnapshot}
              </span>
              {item.kind === 'group' && (
                <span className="rounded-full bg-info-light px-2 py-0.5 text-[10px] font-semibold text-info">
                  {dict.detail.groupBadge}
                </span>
              )}
              {item.kind === 'product' && item.plannedGroupId && (
                <span className="rounded-full bg-info-light/80 px-2 py-0.5 text-[10px] font-medium text-info">
                  {interpolate(dict.detail.fromGroup, { name: groupName(item.plannedGroupId) })}
                </span>
              )}
              <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-text-muted">
                {recipientName(item.recipientId)}
              </span>
              {item.kind === 'product' && !item.includeInStock && (
                <span className="rounded-full bg-accent-light px-2 py-0.5 text-[10px] font-medium text-warning">
                  {dict.detail.excludeFromStock}
                </span>
              )}
            </div>

            <div className="mt-1 flex items-center gap-2 text-xs text-text-muted flex-wrap">
              <span>
                {item.unitPriceMinor !== null
                  ? `${formatMoneyMinor(item.unitPriceMinor, locale, currency)}${
                      item.unitKindSnapshot === 'weight' ? dict.common.perKg : dict.common.perUnit
                    }`
                  : dict.common.noPrice}
              </span>
              {item.plannedQty > 0 && list.state !== 'planned' && (
                <span>
                  · {dict.detail.plannedQtyLabel}: {formatQuantity(item.plannedQty, item.unitKindSnapshot)}
                </span>
              )}
              {list.state === 'in_progress' && item.status === 'in_cart' && (
                <span className="font-medium text-primary">
                  · {dict.detail.cartQtyLabel}: {formatQuantity(item.cartQty, item.unitKindSnapshot)}
                </span>
              )}
              {item.kind === 'group' && !isReadOnly && (
                <button
                  type="button"
                  onClick={() => setVariantModalItem(item)}
                  className="font-medium text-info underline"
                >
                  {interpolate(dict.detail.pickVariantTitle, { name: item.nameSnapshot })}
                </button>
              )}
            </div>

            {isBehindBarrier && editFinished && (
              <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-warning-light p-2 text-[11px] text-warning">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{dict.detail.stocktakeBarrierWarning}</span>
              </div>
            )}
          </div>

          <div className="text-right shrink-0">
            <div className="text-sm font-semibold text-text">
              {lineTotal !== null
                ? formatMoneyMinor(lineTotal, locale, currency)
                : dict.common.noPrice}
            </div>
            {!isReadOnly && (
              <div className="mt-1 flex items-center justify-end gap-1">
                <button
                  type="button"
                  aria-label={dict.common.edit}
                  onClick={() => openEditItem(item)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-text"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={dict.detail.discard}
                  onClick={() =>
                    discardListItem(
                      list.id,
                      item.id,
                      interpolate(dict.detail.discardedToast, { name: item.nameSnapshot }),
                    )
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-destructive-light hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {!isReadOnly && (
          <div className="flex items-center justify-end gap-1.5 pl-9">
            {list.state === 'planned' ? (
              <>
                <button
                  type="button"
                  aria-label="-"
                  onClick={() =>
                    updateListItemQty(list.id, item.id, 'plannedQty', Math.max(1, item.plannedQty - step))
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-muted"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <QtyInput
                  value={item.plannedQty}
                  unitKind={item.unitKindSnapshot}
                  min={1}
                  ariaLabel={dict.detail.plannedQtyLabel}
                  onCommit={(q) => updateListItemQty(list.id, item.id, 'plannedQty', q)}
                />
                <button
                  type="button"
                  aria-label="+"
                  onClick={() => updateListItemQty(list.id, item.id, 'plannedQty', item.plannedQty + step)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-muted"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              item.kind === 'product' && (
                <>
                  <span className="text-[11px] text-text-muted mr-1">{dict.detail.cartQtyLabel}:</span>
                  <button
                    type="button"
                    aria-label="-"
                    onClick={() =>
                      updateListItemQty(list.id, item.id, 'cartQty', Math.max(0, item.cartQty - step))
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-muted"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <QtyInput
                    value={item.cartQty}
                    unitKind={item.unitKindSnapshot}
                    min={0}
                    ariaLabel={dict.detail.cartQtyLabel}
                    onCommit={(q) => updateListItemQty(list.id, item.id, 'cartQty', q)}
                  />
                  <button
                    type="button"
                    aria-label="+"
                    onClick={() => updateListItemQty(list.id, item.id, 'cartQty', item.cartQty + step)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-surface-muted"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </>
              )
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link to="/lists" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="h-4 w-4" />
          {dict.lists.title}
        </Link>
        <div className="flex items-center gap-2">
          {list.state === 'planned' && (
            <button
              type="button"
              onClick={() => startList(list.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-sm font-medium text-text hover:bg-accent-hover"
            >
              <Play className="h-4 w-4" />
              {dict.detail.startShopping}
            </button>
          )}
          {list.state === 'in_progress' && (
            <button
              type="button"
              onClick={openFinishModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-hover"
            >
              <CheckCircle2 className="h-4 w-4" />
              {dict.detail.finishShopping}
            </button>
          )}
          {list.state === 'finished' && (
            <button
              type="button"
              onClick={() => setEditFinished((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium ${
                editFinished
                  ? 'bg-primary text-white'
                  : 'border border-border bg-surface text-text hover:bg-surface-muted'
              }`}
            >
              <Pencil className="h-4 w-4" />
              {editFinished ? dict.detail.exitEditMode : dict.detail.editMode}
            </button>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-text">{storeName}</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  list.state === 'planned'
                    ? 'bg-info-light text-info'
                    : list.state === 'in_progress'
                      ? 'bg-warning-light text-warning'
                      : 'bg-primary-light text-primary'
                }`}
              >
                {dict.listState[list.state]}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">{list.date}</p>
          </div>
          <div className="text-right">
            {list.state === 'in_progress' ? (
              <>
                <div className="text-lg font-bold text-primary">
                  {formatMoneyMinor(totals.inCartMinor, locale, currency)}
                </div>
                <div className="text-xs text-text-muted">
                  {dict.detail.subtotalEstimated}:{' '}
                  {formatMoneyMinor(totals.estimatedTotalMinor, locale, currency)}
                </div>
              </>
            ) : (
              <>
                <div className="text-lg font-bold text-text">
                  {formatMoneyMinor(
                    list.state === 'finished' ? totals.inCartMinor : totals.estimatedTotalMinor,
                    locale,
                    currency,
                  )}
                </div>
                <div className="text-xs text-text-muted">
                  {list.state === 'finished' ? dict.detail.subtotalReal : dict.detail.subtotalEstimated}
                </div>
              </>
            )}
            {totals.missingPriceCount > 0 && (
              <div className="text-[11px] text-warning">
                {totals.missingPriceCount === 1
                  ? dict.common.missingPriceOne
                  : interpolate(dict.common.missingPrices, { count: totals.missingPriceCount })}
              </div>
            )}
          </div>
        </div>

        {isReadOnly && (
          <div className="rounded-xl bg-surface-muted px-3 py-2 text-xs text-text-muted">
            {dict.detail.readOnlyNotice}
          </div>
        )}

        {!isReadOnly && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-text-muted">{dict.detail.recipientLabel}:</span>
              {activeRecipients.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRecipientId(r.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    effectiveRecipientId === r.id
                      ? 'bg-primary text-white'
                      : 'border border-border bg-surface text-text-muted hover:bg-surface-muted'
                  }`}
                >
                  {r.name}
                </button>
              ))}
            </div>

            <CatalogAutocomplete
              storeId={list.storeId}
              allowGroups={list.state === 'planned'}
              onSelectProduct={(productId) => {
                addProductToList({ listId: list.id, productId, recipientId: effectiveRecipientId })
              }}
              onSelectGroup={(groupId) => {
                addGroupToList({ listId: list.id, groupId, recipientId: effectiveRecipientId })
              }}
              onQuickCreateProduct={(name, unitKind, priceMinor, groupId) => {
                const productId = createProduct({
                  name,
                  unitKind,
                  storeId: list.storeId,
                  priceMinor,
                  groupId,
                })
                addProductToList({ listId: list.id, productId, recipientId: effectiveRecipientId })
              }}
              onQuickCreateGroup={(name, unitKind) => {
                const groupId = createProductGroup(name, unitKind)
                addGroupToList({ listId: list.id, groupId, recipientId: effectiveRecipientId })
              }}
            />

            {list.state === 'in_progress' && (
              <button
                type="button"
                onClick={() => {
                  setScanBanner(null)
                  setScannerOpen(true)
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-hover touch-target"
              >
                <Camera className="h-4 w-4" />
                {dict.detail.scanButton}
              </button>
            )}
          </div>
        )}
      </section>

      <div className="flex rounded-xl border border-border bg-surface-muted p-1">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
            tab === 'list' ? 'bg-surface text-text shadow-sm' : 'text-text-muted'
          }`}
        >
          {dict.detail.tabList} ({activeItems.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('recipient')}
          className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
            tab === 'recipient' ? 'bg-surface text-text shadow-sm' : 'text-text-muted'
          }`}
        >
          {dict.detail.tabByRecipient}
        </button>
      </div>

      {tab === 'list' ? (
        <div className="space-y-4">
          {activeItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
              {dict.detail.noItems}
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
              {activeItems.map(renderItemRow)}
            </div>
          )}

          {discardedItems.length > 0 && (
            <div className="rounded-2xl border border-border bg-surface overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDiscarded((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-text-muted hover:bg-surface-muted"
              >
                <span>{interpolate(dict.detail.discardedSection, { count: discardedItems.length })}</span>
                <span>{showDiscarded ? '−' : '+'}</span>
              </button>
              {showDiscarded && (
                <div className="divide-y divide-border border-t border-border">
                  {discardedItems.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <span className="truncate line-through text-text-muted">{item.nameSnapshot}</span>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => restoreListItem(list.id, item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-muted"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {dict.common.restore}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {recipientSubtotals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
              {dict.detail.noItems}
            </div>
          ) : (
            recipientSubtotals.map((sub) => {
              const bucketItems = activeItems.filter((i) => {
                if (i.recipientId !== sub.recipientId) return false
                if (list.state === 'finished' && i.status !== 'in_cart') return false
                if (list.state === 'planned' && i.status !== 'planned') return false
                return true
              })
              const displayMinor =
                list.state === 'planned' ? sub.estimatedTotalMinor : sub.inCartMinor
              return (
                <section
                  key={sub.recipientId}
                  className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-3">
                    <div>
                      <h3 className="font-semibold text-text">{recipientName(sub.recipientId)}</h3>
                      <p className="text-xs text-text-muted">
                        {sub.itemCount === 1
                          ? dict.detail.itemCountOne
                          : interpolate(dict.detail.itemCountMany, { count: sub.itemCount })}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-text">
                        {formatMoneyMinor(displayMinor, locale, currency)}
                      </div>
                      {sub.missingPriceCount > 0 && (
                        <div className="text-[11px] text-warning">
                          {sub.missingPriceCount === 1
                            ? dict.common.missingPriceOne
                            : interpolate(dict.common.missingPrices, { count: sub.missingPriceCount })}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="divide-y divide-border">{bucketItems.map(renderItemRow)}</div>
                </section>
              )
            })
          )}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-surface p-4 space-y-2">
        <label htmlFor="list-note" className="block text-xs font-medium text-text-muted">
          {dict.common.notes}
        </label>
        <textarea
          id="list-note"
          rows={2}
          disabled={isReadOnly}
          value={list.note}
          onChange={(e) => updateListMeta(list.id, { note: e.target.value })}
          className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm disabled:opacity-60"
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              if (window.confirm(dict.detail.deleteListConfirm)) {
                setListArchived(list.id, true)
                navigate('/lists')
              }
            }}
            className="text-xs font-medium text-destructive hover:underline"
          >
            {dict.common.archive}
          </button>
        </div>
      </div>

      {/* Scanner Modal */}
      <Modal
        open={scannerOpen}
        title={dict.scanner.title}
        closeLabel={dict.common.close}
        onClose={() => setScannerOpen(false)}
      >
        <div className="space-y-3">
          {scanBanner && (
            <div className="rounded-xl bg-primary-light px-3 py-2 text-sm font-medium text-primary">
              {scanBanner}
            </div>
          )}
          <BarcodeScanner continuousDefault onScan={(code) => handleBarcode(code)} />
        </div>
      </Modal>

      {/* Variant Picker for ProductGroup */}
      <Modal
        open={variantModalItem !== null}
        title={variantModalItem ? interpolate(dict.detail.pickVariantTitle, { name: variantModalItem.nameSnapshot }) : ''}
        closeLabel={dict.common.close}
        onClose={() => setVariantModalItem(null)}
      >
        {variantModalItem && (
          <div className="space-y-4">
            <p className="text-xs text-text-muted">{dict.detail.pickVariantHint}</p>
            <div className="divide-y divide-border rounded-xl border border-border">
              {data.products
                .filter((p) => !p.archived && p.groupId === variantModalItem.groupId)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      fulfillGroupWithProduct({
                        listId: list.id,
                        placeholderId: variantModalItem.id,
                        productId: p.id,
                        qty: p.unitKind === 'weight' ? 500 : 1,
                      })
                      if (variantModalItem.plannedQty <= (p.unitKind === 'weight' ? 500 : 1)) {
                        setVariantModalItem(null)
                      }
                    }}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-surface-muted"
                  >
                    <span className="font-medium">{p.name}</span>
                    <span className="text-xs text-text-muted">
                      {p.pricesByStore[list.storeId]
                        ? formatMoneyMinor(p.pricesByStore[list.storeId].priceMinor, locale, currency)
                        : dict.common.noPrice}
                    </span>
                  </button>
                ))}
              {data.products.filter((p) => !p.archived && p.groupId === variantModalItem.groupId).length === 0 && (
                <p className="p-3 text-xs text-text-muted">{dict.detail.noVariantsInGroup}</p>
              )}
            </div>

            <form
              className="space-y-2 border-t border-border pt-3"
              onSubmit={(e) => {
                e.preventDefault()
                const trimmed = newVariantName.trim()
                if (!trimmed) return
                const productId = createProduct({
                  name: trimmed,
                  unitKind: variantModalItem.unitKindSnapshot,
                  groupId: variantModalItem.groupId,
                  storeId: list.storeId,
                  priceMinor: newVariantPrice,
                })
                fulfillGroupWithProduct({
                  listId: list.id,
                  placeholderId: variantModalItem.id,
                  productId,
                  qty: variantModalItem.unitKindSnapshot === 'weight' ? 500 : 1,
                })
                setNewVariantName('')
                setNewVariantPrice(null)
                setVariantModalItem(null)
              }}
            >
              <div className="text-xs font-semibold text-text">
                {interpolate(dict.detail.createVariantInGroup, { name: variantModalItem.nameSnapshot })}
              </div>
              <input
                value={newVariantName}
                onChange={(e) => setNewVariantName(e.target.value)}
                placeholder={dict.common.name}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
              <PriceInput
                valueMinor={newVariantPrice}
                onChangeMinor={setNewVariantPrice}
                placeholder={dict.common.price}
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white"
              >
                {dict.common.add}
              </button>
            </form>
          </div>
        )}
      </Modal>

      {/* Finish List Checklist Modal */}
      <Modal
        open={finishModalOpen}
        title={dict.detail.finishTitle}
        closeLabel={dict.common.close}
        onClose={() => setFinishModalOpen(false)}
      >
        <div className="space-y-3">
          <p className="text-xs text-text-muted">{dict.detail.finishHint}</p>
          {remainingPlannedCount > 0 && (
            <div className="rounded-xl bg-warning-light px-3 py-2 text-xs text-warning">
              {interpolate(dict.detail.finishUnpickedNotice, { count: remainingPlannedCount })}
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const next: Record<string, boolean> = {}
                for (const i of inCartItems) next[i.id] = true
                setStockDecisions(next)
              }}
              className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium"
            >
              {dict.common.selectAll}
            </button>
            <button
              type="button"
              onClick={() => {
                const next: Record<string, boolean> = {}
                for (const i of inCartItems) next[i.id] = false
                setStockDecisions(next)
              }}
              className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium"
            >
              {dict.common.deselectAll}
            </button>
          </div>
          <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border">
            {inCartItems.map((item) => (
              <label key={item.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm cursor-pointer">
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={stockDecisions[item.id] ?? item.includeInStock}
                    onChange={(e) =>
                      setStockDecisions((prev) => ({ ...prev, [item.id]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="truncate">{item.nameSnapshot}</span>
                </span>
                <span className="shrink-0 text-xs text-text-muted">
                  {formatQuantity(item.cartQty, item.unitKindSnapshot)} · {recipientName(item.recipientId)}
                </span>
              </label>
            ))}
            {inCartItems.length === 0 && (
              <p className="p-4 text-center text-xs text-text-muted">{dict.common.empty}</p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFinishModalOpen(false)}
              className="rounded-xl border border-border px-4 py-2 text-sm font-medium"
            >
              {dict.common.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                finishList(list.id, stockDecisions)
                setFinishModalOpen(false)
              }}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
            >
              {dict.detail.finishConfirm}
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Item Modal */}
      <Modal
        open={editingItem !== null}
        title={dict.detail.editItemTitle}
        closeLabel={dict.common.close}
        onClose={() => setEditingItem(null)}
      >
        {editingItem && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              updateListItemMeta(list.id, editingItem.id, {
                recipientId: editRecipientId,
                unitPriceMinor: editPriceMinor,
                includeInStock: editingItem.kind === 'product' ? editIncludeInStock : false,
                updateCatalogPrice: editUpdateCatalog && editingItem.kind === 'product',
              })
              setEditingItem(null)
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-text-muted">
                {dict.common.price} {editingItem.unitKindSnapshot === 'weight' ? dict.common.perKg : ''}
              </label>
              <PriceInput valueMinor={editPriceMinor} onChangeMinor={setEditPriceMinor} />
            </div>
            {editingItem.kind === 'product' && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editUpdateCatalog}
                  onChange={(e) => setEditUpdateCatalog(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                {dict.detail.updateStorePrice} ({storeName})
              </label>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-text-muted">
                {dict.detail.recipientLabel}
              </label>
              <select
                value={editRecipientId}
                onChange={(e) => setEditRecipientId(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                {activeRecipients.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            {editingItem.kind === 'product' && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editIncludeInStock}
                  onChange={(e) => setEditIncludeInStock(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                {dict.detail.includeInStock}
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-xl border border-border px-4 py-2 text-sm"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white"
              >
                {dict.common.save}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Disambiguate Recipient Modal */}
      <Modal
        open={disambiguate !== null}
        title={dict.detail.disambiguateTitle}
        closeLabel={dict.common.close}
        onClose={() => setDisambiguate(null)}
      >
        {disambiguate && (
          <div className="space-y-3">
            <p className="text-sm text-text-muted">{dict.detail.disambiguateBody}</p>
            <div className="space-y-2">
              {disambiguate.candidateItemIds.map((cid) => {
                const candidate = list.items.find((i) => i.id === cid)
                if (!candidate) return null
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => {
                      const code = disambiguate.barcode
                      setDisambiguate(null)
                      handleBarcode(code, candidate.recipientId)
                    }}
                    className="flex w-full items-center justify-between rounded-xl border border-border px-4 py-3 text-sm hover:bg-surface-muted"
                  >
                    <span className="font-medium">{recipientName(candidate.recipientId)}</span>
                    <span className="text-xs text-text-muted">{candidate.nameSnapshot}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </Modal>

      {/* Archived Product Scan Modal */}
      <Modal
        open={archivedPrompt !== null}
        title={dict.detail.archivedScanTitle}
        closeLabel={dict.common.close}
        onClose={() => setArchivedPrompt(null)}
      >
        {archivedPrompt && (
          <div className="space-y-4">
            <p className="text-sm text-text-muted">
              {interpolate(dict.detail.archivedScanBody, {
                name: data.products.find((p) => p.id === archivedPrompt.productId)?.name ?? '',
              })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchivedPrompt(null)}
                className="rounded-xl border border-border px-4 py-2 text-sm"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  const { productId, barcode } = archivedPrompt
                  setProductArchived(productId, false)
                  setArchivedPrompt(null)
                  handleBarcode(barcode)
                }}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white"
              >
                {dict.detail.restoreAndAdd}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Unknown Barcode Quick-Create Modal */}
      <Modal
        open={unknownPrompt !== null}
        title={dict.detail.unknownBarcodeTitle}
        closeLabel={dict.common.close}
        onClose={() => setUnknownPrompt(null)}
      >
        {unknownPrompt && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              const trimmed = unknownPrompt.name.trim()
              if (!trimmed) return
              const productId = createProduct({
                name: trimmed,
                unitKind: unknownPrompt.unitKind,
                barcodes: unknownPrompt.skipBarcodeSave ? [] : [unknownPrompt.barcode],
                groupId: unknownPrompt.groupId || null,
                storeId: list.storeId,
                priceMinor: unknownPrompt.priceMinor,
              })
              addProductToList({ listId: list.id, productId, recipientId: effectiveRecipientId })
              setScanBanner(interpolate(dict.detail.addedToast, { name: trimmed }))
              setUnknownPrompt(null)
            }}
          >
            <div className="rounded-lg bg-surface-muted px-3 py-2 text-xs font-mono text-text-muted">
              {unknownPrompt.barcode}
            </div>
            {unknownPrompt.isVariableWeight && (
              <div className="rounded-xl bg-warning-light px-3 py-2 text-xs text-warning">
                {dict.detail.variableWeightWarning}
              </div>
            )}
            <input
              required
              autoFocus
              value={unknownPrompt.name}
              onChange={(e) => setUnknownPrompt({ ...unknownPrompt, name: e.target.value })}
              placeholder={dict.common.name}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={unknownPrompt.unitKind}
                onChange={(e) =>
                  setUnknownPrompt({ ...unknownPrompt, unitKind: e.target.value as UnitKind })
                }
                className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="unit">{dict.catalog.unitOption}</option>
                <option value="weight">{dict.catalog.weightOption}</option>
              </select>
              <PriceInput
                valueMinor={unknownPrompt.priceMinor}
                onChangeMinor={(m) => setUnknownPrompt({ ...unknownPrompt, priceMinor: m })}
                placeholder={dict.common.price}
              />
            </div>
            <select
              value={unknownPrompt.groupId}
              onChange={(e) => setUnknownPrompt({ ...unknownPrompt, groupId: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="">{dict.catalog.groupLabel} ({dict.common.optional})</option>
              {data.productGroups
                .filter((g) => !g.archived)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-text-muted">
              <input
                type="checkbox"
                checked={unknownPrompt.skipBarcodeSave}
                onChange={(e) =>
                  setUnknownPrompt({ ...unknownPrompt, skipBarcodeSave: e.target.checked })
                }
                className="h-4 w-4 accent-primary"
              />
              {dict.detail.skipBarcodeSave}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUnknownPrompt(null)}
                className="rounded-xl border border-border px-4 py-2 text-sm"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white"
              >
                {dict.common.add}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
