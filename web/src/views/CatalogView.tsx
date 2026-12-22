import { useMemo, useState } from 'react'
import { Archive, Camera, Pencil, Plus, RotateCcw, Star, X } from 'lucide-react'
import { findBarcodeOwner, type Product, type ProductGroup, type Recipient, type Store, type UnitKind } from '../domain'
import { BarcodeScanner } from '../components/BarcodeScanner'
import { Modal } from '../components/Modal'
import { PriceInput } from '../components/PriceInput'
import { formatMoneyMinor, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

type Tab = 'products' | 'groups' | 'stores' | 'recipients'

export function CatalogView() {
  const data = useAppStore((s) => s.data)
  const dict = getDict(data.settings.locale)
  const locale = data.settings.locale
  const currency = data.settings.currency

  const createProduct = useAppStore((s) => s.createProduct)
  const updateProduct = useAppStore((s) => s.updateProduct)
  const setProductStorePrice = useAppStore((s) => s.setProductStorePrice)
  const setProductArchived = useAppStore((s) => s.setProductArchived)

  const createProductGroup = useAppStore((s) => s.createProductGroup)
  const updateProductGroup = useAppStore((s) => s.updateProductGroup)
  const setProductGroupArchived = useAppStore((s) => s.setProductGroupArchived)

  const createStore = useAppStore((s) => s.createStore)
  const updateStore = useAppStore((s) => s.updateStore)
  const setStoreArchived = useAppStore((s) => s.setStoreArchived)

  const createRecipient = useAppStore((s) => s.createRecipient)
  const updateRecipient = useAppStore((s) => s.updateRecipient)
  const setDefaultRecipient = useAppStore((s) => s.setDefaultRecipient)
  const setRecipientArchived = useAppStore((s) => s.setRecipientArchived)

  const [tab, setTab] = useState<Tab>('products')
  const [showArchived, setShowArchived] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  // Product modal state
  const [productModal, setProductModal] = useState<{ mode: 'new' | 'edit'; product?: Product } | null>(null)
  const [pName, setPName] = useState('')
  const [pUnit, setPUnit] = useState<UnitKind>('unit')
  const [pGroupId, setPGroupId] = useState('')
  const [pBarcodes, setPBarcodes] = useState<string[]>([])
  const [pBarcodeInput, setPBarcodeInput] = useState('')
  const [pBarcodeScanOpen, setPBarcodeScanOpen] = useState(false)
  const [pTrackSuggestions, setPTrackSuggestions] = useState(true)
  const [pPriceStoreId, setPPriceStoreId] = useState('')
  const [pPriceMinor, setPPriceMinor] = useState<number | null>(null)

  // Simple entity modal states
  const [groupModal, setGroupModal] = useState<{ mode: 'new' | 'edit'; group?: ProductGroup } | null>(null)
  const [gName, setGName] = useState('')
  const [gUnit, setGUnit] = useState<UnitKind>('unit')

  const [storeModal, setStoreModal] = useState<{ mode: 'new' | 'edit'; store?: Store } | null>(null)
  const [sName, setSName] = useState('')

  const [recipientModal, setRecipientModal] = useState<{ mode: 'new' | 'edit'; recipient?: Recipient } | null>(null)
  const [rName, setRName] = useState('')
  const [rAffectsStock, setRAffectsStock] = useState(true)

  const products = useMemo(
    () =>
      data.products
        .filter((p) => (showArchived ? true : !p.archived))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data.products, showArchived],
  )
  const groups = useMemo(
    () =>
      data.productGroups
        .filter((g) => (showArchived ? true : !g.archived))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data.productGroups, showArchived],
  )
  const stores = useMemo(
    () =>
      data.stores
        .filter((s) => (showArchived ? true : !s.archived))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data.stores, showArchived],
  )
  const recipients = useMemo(
    () =>
      data.recipients
        .filter((r) => (showArchived ? true : !r.archived))
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name)),
    [data.recipients, showArchived],
  )

  const openNewProduct = () => {
    setErrorBanner(null)
    setPName('')
    setPUnit('unit')
    setPGroupId('')
    setPBarcodes([])
    setPBarcodeInput('')
    setPTrackSuggestions(true)
    setPPriceStoreId(data.stores.find((s) => !s.archived)?.id ?? '')
    setPPriceMinor(null)
    setProductModal({ mode: 'new' })
  }

  const openEditProduct = (product: Product) => {
    setErrorBanner(null)
    setPName(product.name)
    setPUnit(product.unitKind)
    setPGroupId(product.groupId ?? '')
    setPBarcodes(product.barcodes)
    setPBarcodeInput('')
    setPTrackSuggestions(product.trackSuggestions)
    setPPriceStoreId(data.stores.find((s) => !s.archived)?.id ?? '')
    setPPriceMinor(null)
    setProductModal({ mode: 'edit', product })
  }

  const addBarcodeToDraft = (raw: string) => {
    const code = raw.trim()
    if (!code) return
    const owner = findBarcodeOwner(data.products, code, productModal?.product?.id)
    if (owner) {
      setErrorBanner(interpolate(dict.catalog.barcodeDuplicate, { name: owner.name }))
      return
    }
    setErrorBanner(null)
    setPBarcodes((prev) => (prev.includes(code) ? prev : [...prev, code]))
    setPBarcodeInput('')
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'products', label: dict.catalog.tabProducts },
    { id: 'groups', label: dict.catalog.tabGroups },
    { id: 'stores', label: dict.catalog.tabStores },
    { id: 'recipients', label: dict.catalog.tabRecipients },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-xl font-bold text-text">{dict.catalog.title}</h1>
        <label className="inline-flex items-center gap-1.5 text-xs text-text-muted cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          {dict.common.showArchived}
        </label>
      </div>

      {errorBanner && (
        <div className="rounded-xl bg-destructive-light px-3 py-2 text-xs text-destructive flex items-center justify-between">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)} aria-label={dict.common.close}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-4 rounded-xl border border-border bg-surface-muted p-1 text-xs sm:text-sm">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id)
              setErrorBanner(null)
            }}
            className={`rounded-lg py-2 font-medium transition-colors ${
              tab === t.id ? 'bg-surface text-text shadow-sm' : 'text-text-muted'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={openNewProduct}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" />
            {dict.catalog.newProduct}
          </button>

          {products.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
              {dict.common.empty}
            </div>
          ) : (
            <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
              {products.map((product) => {
                const group = data.productGroups.find((g) => g.id === product.groupId)
                return (
                  <div key={product.id} className="flex items-center justify-between gap-2 p-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`font-medium text-sm ${product.archived ? 'line-through text-text-muted' : 'text-text'}`}>
                          {product.name}
                        </span>
                        {group && (
                          <span className="rounded-full bg-info-light px-2 py-0.5 text-[10px] font-medium text-info">
                            {group.name}
                          </span>
                        )}
                        {product.unitKind === 'weight' && (
                          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] text-text-muted">
                            g / kg
                          </span>
                        )}
                        {product.archived && (
                          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] text-text-muted">
                            {dict.common.archived}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">
                        {product.barcodes.length > 0 ? product.barcodes.join(', ') : '—'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={dict.common.edit}
                        onClick={() => openEditProduct(product)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={product.archived ? dict.common.restore : dict.common.archive}
                        onClick={() => setProductArchived(product.id, !product.archived)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-destructive"
                      >
                        {product.archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* GROUPS */}
      {tab === 'groups' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setGName('')
              setGUnit('unit')
              setGroupModal({ mode: 'new' })
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" />
            {dict.catalog.newGroup}
          </button>

          {groups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
              {dict.common.empty}
            </div>
          ) : (
            <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
              {groups.map((group) => {
                const count = data.products.filter((p) => !p.archived && p.groupId === group.id).length
                return (
                  <div key={group.id} className="flex items-center justify-between gap-2 p-3.5">
                    <div className="min-w-0">
                      <div className={`font-medium text-sm ${group.archived ? 'line-through text-text-muted' : 'text-text'}`}>
                        {group.name}
                      </div>
                      <div className="text-xs text-text-muted">
                        {interpolate(dict.catalog.membersCount, { count })} ·{' '}
                        {group.unitKind === 'weight' ? dict.common.weight : dict.common.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={dict.common.edit}
                        onClick={() => {
                          setGName(group.name)
                          setGUnit(group.unitKind)
                          setGroupModal({ mode: 'edit', group })
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={group.archived ? dict.common.restore : dict.common.archive}
                        onClick={() => setProductGroupArchived(group.id, !group.archived)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-destructive"
                      >
                        {group.archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* STORES */}
      {tab === 'stores' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setSName('')
              setStoreModal({ mode: 'new' })
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" />
            {dict.catalog.newStore}
          </button>

          {stores.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
              {dict.common.empty}
            </div>
          ) : (
            <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
              {stores.map((store) => (
                <div key={store.id} className="flex items-center justify-between gap-2 p-3.5">
                  <span className={`font-medium text-sm ${store.archived ? 'line-through text-text-muted' : 'text-text'}`}>
                    {store.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={dict.common.edit}
                      onClick={() => {
                        setSName(store.name)
                        setStoreModal({ mode: 'edit', store })
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={store.archived ? dict.common.restore : dict.common.archive}
                      onClick={() => setStoreArchived(store.id, !store.archived)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-destructive"
                    >
                      {store.archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RECIPIENTS */}
      {tab === 'recipients' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setRName('')
              setRAffectsStock(false)
              setRecipientModal({ mode: 'new' })
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" />
            {dict.catalog.newRecipient}
          </button>

          <div className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
            {recipients.map((rec) => (
              <div key={rec.id} className="flex items-center justify-between gap-2 p-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`font-medium text-sm ${rec.archived ? 'line-through text-text-muted' : 'text-text'}`}>
                      {rec.name}
                    </span>
                    {rec.isDefault && (
                      <span className="rounded-full bg-primary-light px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {dict.common.default}
                      </span>
                    )}
                    {!rec.affectsStock && (
                      <span className="rounded-full bg-accent-light px-2 py-0.5 text-[10px] font-medium text-warning">
                        {dict.detail.excludeFromStock}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!rec.archived && !rec.isDefault && (
                    <button
                      type="button"
                      title={dict.common.makeDefault}
                      aria-label={dict.common.makeDefault}
                      onClick={() => setDefaultRecipient(rec.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-primary"
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={dict.common.edit}
                    onClick={() => {
                      setRName(rec.name)
                      setRAffectsStock(rec.affectsStock)
                      setRecipientModal({ mode: 'edit', recipient: rec })
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={rec.archived ? dict.common.restore : dict.common.archive}
                    onClick={() => {
                      const res = setRecipientArchived(rec.id, !rec.archived)
                      if (!res.ok) {
                        setErrorBanner(dict.catalog.cannotArchiveDefault)
                      }
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted hover:text-destructive"
                  >
                    {rec.archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Product Modal */}
      <Modal
        open={productModal !== null}
        title={productModal?.mode === 'edit' ? dict.catalog.editProduct : dict.catalog.newProduct}
        closeLabel={dict.common.close}
        onClose={() => {
          setProductModal(null)
          setPBarcodeScanOpen(false)
        }}
      >
        {productModal && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              const trimmed = pName.trim()
              if (!trimmed) return
              if (productModal.mode === 'new') {
                createProduct({
                  name: trimmed,
                  unitKind: pUnit,
                  barcodes: pBarcodes,
                  groupId: pGroupId || null,
                  storeId: pPriceStoreId || undefined,
                  priceMinor: pPriceMinor,
                  trackSuggestions: pTrackSuggestions,
                })
              } else if (productModal.product) {
                updateProduct(productModal.product.id, {
                  name: trimmed,
                  unitKind: pUnit,
                  barcodes: pBarcodes,
                  groupId: pGroupId || null,
                  trackSuggestions: pTrackSuggestions,
                })
              }
              setProductModal(null)
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-text-muted">{dict.common.name}</label>
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-text-muted">{dict.catalog.unitKindLabel}</label>
                <select
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value as UnitKind)}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                >
                  <option value="unit">{dict.catalog.unitOption}</option>
                  <option value="weight">{dict.catalog.weightOption}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-muted">{dict.catalog.groupLabel}</label>
                <select
                  value={pGroupId}
                  onChange={(e) => setPGroupId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                >
                  <option value="">{dict.common.none}</option>
                  {data.productGroups
                    .filter((g) => !g.archived)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-text-muted">{dict.catalog.barcodes}</label>
              <div className="flex flex-wrap gap-1.5">
                {pBarcodes.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-mono"
                  >
                    {code}
                    <button
                      type="button"
                      onClick={() => setPBarcodes((prev) => prev.filter((c) => c !== code))}
                      aria-label={dict.common.delete}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={pBarcodeInput}
                  onChange={(e) => setPBarcodeInput(e.target.value)}
                  placeholder="770..."
                  className="flex-1 rounded-lg border border-border px-3 py-1.5 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => addBarcodeToDraft(pBarcodeInput)}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium"
                >
                  {dict.common.add}
                </button>
                <button
                  type="button"
                  aria-label={dict.catalog.scanToAddBarcode}
                  onClick={() => setPBarcodeScanOpen((v) => !v)}
                  className="inline-flex items-center justify-center rounded-lg border border-border px-2.5 py-1.5 text-text-muted hover:bg-surface-muted"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>
              {pBarcodeScanOpen && (
                <BarcodeScanner
                  showModeToggle={false}
                  onScan={(code) => {
                    addBarcodeToDraft(code)
                    setPBarcodeScanOpen(false)
                  }}
                />
              )}
            </div>

            {productModal.mode === 'edit' && productModal.product && (
              <div className="space-y-2 border-t border-border pt-3">
                <div className="text-xs font-semibold text-text">{dict.catalog.storePrices}</div>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {Object.entries(productModal.product.pricesByStore).map(([storeId, info]) => (
                    <div key={storeId} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span>{data.stores.find((s) => s.id === storeId)?.name ?? storeId}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">
                          {formatMoneyMinor(info.priceMinor, locale, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setProductStorePrice(productModal.product!.id, storeId, null)}
                          className="text-destructive"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {data.stores.filter((s) => !s.archived).length > 0 && (
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <select
                      value={pPriceStoreId}
                      onChange={(e) => setPPriceStoreId(e.target.value)}
                      className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs"
                    >
                      {data.stores
                        .filter((s) => !s.archived)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                    <PriceInput valueMinor={pPriceMinor} onChangeMinor={setPPriceMinor} className="py-1.5 text-xs" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!pPriceStoreId || pPriceMinor === null) return
                        setProductStorePrice(productModal.product!.id, pPriceStoreId, pPriceMinor)
                        setPPriceMinor(null)
                      }}
                      className="rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium text-white"
                    >
                      {dict.common.add}
                    </button>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pTrackSuggestions}
                onChange={(e) => setPTrackSuggestions(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              {dict.catalog.trackSuggestions}
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProductModal(null)}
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

      {/* Group Modal */}
      <Modal
        open={groupModal !== null}
        title={groupModal?.mode === 'edit' ? dict.catalog.editGroup : dict.catalog.newGroup}
        closeLabel={dict.common.close}
        onClose={() => setGroupModal(null)}
      >
        {groupModal && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!gName.trim()) return
              if (groupModal.mode === 'new') createProductGroup(gName, gUnit)
              else if (groupModal.group) updateProductGroup(groupModal.group.id, { name: gName, unitKind: gUnit })
              setGroupModal(null)
            }}
          >
            <input
              required
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder={dict.common.name}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
            <select
              value={gUnit}
              onChange={(e) => setGUnit(e.target.value as UnitKind)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="unit">{dict.catalog.unitOption}</option>
              <option value="weight">{dict.catalog.weightOption}</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setGroupModal(null)} className="rounded-xl border border-border px-4 py-2 text-sm">
                {dict.common.cancel}
              </button>
              <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white">
                {dict.common.save}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Store Modal */}
      <Modal
        open={storeModal !== null}
        title={storeModal?.mode === 'edit' ? dict.catalog.editStore : dict.catalog.newStore}
        closeLabel={dict.common.close}
        onClose={() => setStoreModal(null)}
      >
        {storeModal && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!sName.trim()) return
              if (storeModal.mode === 'new') createStore(sName)
              else if (storeModal.store) updateStore(storeModal.store.id, sName)
              setStoreModal(null)
            }}
          >
            <input
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder={dict.common.name}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStoreModal(null)} className="rounded-xl border border-border px-4 py-2 text-sm">
                {dict.common.cancel}
              </button>
              <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white">
                {dict.common.save}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Recipient Modal */}
      <Modal
        open={recipientModal !== null}
        title={recipientModal?.mode === 'edit' ? dict.catalog.editRecipient : dict.catalog.newRecipient}
        closeLabel={dict.common.close}
        onClose={() => setRecipientModal(null)}
      >
        {recipientModal && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!rName.trim()) return
              if (recipientModal.mode === 'new') createRecipient(rName, rAffectsStock)
              else if (recipientModal.recipient)
                updateRecipient(recipientModal.recipient.id, { name: rName, affectsStock: rAffectsStock })
              setRecipientModal(null)
            }}
          >
            <input
              required
              value={rName}
              onChange={(e) => setRName(e.target.value)}
              placeholder={dict.common.name}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={rAffectsStock}
                onChange={(e) => setRAffectsStock(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              {dict.catalog.affectsStock}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRecipientModal(null)} className="rounded-xl border border-border px-4 py-2 text-sm">
                {dict.common.cancel}
              </button>
              <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white">
                {dict.common.save}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
