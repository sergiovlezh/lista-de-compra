import { useMemo, useState } from 'react'
import { Layers, Package, Plus, Search } from 'lucide-react'
import { searchCatalog, type UnitKind } from '../domain'
import { formatMoneyMinor, getDict, interpolate } from '../i18n'
import { useAppStore } from '../store/useAppStore'

interface CatalogAutocompleteProps {
  storeId: string
  allowGroups: boolean
  onSelectProduct: (productId: string) => void
  onSelectGroup: (groupId: string) => void
  onQuickCreateProduct: (name: string, unitKind: UnitKind, priceMinor: number | null, groupId: string | null) => void
  onQuickCreateGroup?: (name: string, unitKind: UnitKind) => void
}

export function CatalogAutocomplete({
  storeId,
  allowGroups,
  onSelectProduct,
  onSelectGroup,
  onQuickCreateProduct,
  onQuickCreateGroup,
}: CatalogAutocompleteProps) {
  const data = useAppStore((s) => s.data)
  const dict = getDict(data.settings.locale)
  const [query, setQuery] = useState('')
  const [storeOnly, setStoreOnly] = useState(false)
  const [open, setOpen] = useState(false)
  const [quickUnit, setQuickUnit] = useState<UnitKind>('unit')

  const hits = useMemo(() => {
    const raw = searchCatalog({
      query,
      storeId,
      storeOnly,
      products: data.products,
      groups: allowGroups ? data.productGroups : [],
    })
    return raw.slice(0, 12)
  }, [query, storeId, storeOnly, data.products, data.productGroups, allowGroups])

  const trimmed = query.trim()

  const handleSelectHit = (kind: 'product' | 'group', id: string) => {
    setQuery('')
    setOpen(false)
    if (kind === 'product') onSelectProduct(id)
    else onSelectGroup(id)
  }

  return (
    <div className="space-y-2 relative">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            value={query}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 180)}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(true)
            }}
            placeholder={dict.detail.addPlaceholder}
            className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm text-text focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={storeOnly}
            onChange={(e) => setStoreOnly(e.target.checked)}
            className="h-4 w-4 accent-primary rounded"
          />
          {dict.detail.storeOnlyFilter}
        </label>
        {trimmed && (
          <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setQuickUnit('unit')}
              className={`rounded px-2 py-0.5 ${quickUnit === 'unit' ? 'bg-surface text-text shadow-sm' : ''}`}
            >
              {dict.common.unit}
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setQuickUnit('weight')}
              className={`rounded px-2 py-0.5 ${quickUnit === 'weight' ? 'bg-surface text-text shadow-sm' : ''}`}
            >
              {dict.common.weight}
            </button>
          </div>
        )}
      </div>

      {open && (hits.length > 0 || trimmed) && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface shadow-lg divide-y divide-border">
          {hits.map((hit) => (
            <button
              key={`${hit.kind}:${hit.id}`}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleSelectHit(hit.kind, hit.id)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-surface-muted"
            >
              <span className="flex items-center gap-2 min-w-0">
                {hit.kind === 'group' ? (
                  <Layers className="h-4 w-4 shrink-0 text-info" />
                ) : (
                  <Package className="h-4 w-4 shrink-0 text-primary" />
                )}
                <span className="truncate font-medium text-text">{hit.name}</span>
                {hit.kind === 'group' && (
                  <span className="shrink-0 rounded-full bg-info-light px-2 py-0.5 text-[10px] font-semibold text-info">
                    {dict.detail.groupBadge}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-text-muted">
                {hit.storePriceMinor !== null
                  ? `${formatMoneyMinor(hit.storePriceMinor, data.settings.locale, data.settings.currency)}${
                      hit.unitKind === 'weight' ? dict.common.perKg : ''
                    }`
                  : dict.common.noPrice}
              </span>
            </button>
          ))}

          {trimmed && (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onQuickCreateProduct(trimmed, quickUnit, null, null)
                  setQuery('')
                  setOpen(false)
                }}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-primary hover:bg-primary-light/50"
              >
                <Plus className="h-4 w-4" />
                {interpolate(dict.detail.quickCreateProduct, { query: trimmed })}
              </button>
              {allowGroups && onQuickCreateGroup && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onQuickCreateGroup(trimmed, quickUnit)
                    setQuery('')
                    setOpen(false)
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-info hover:bg-info-light/60"
                >
                  <Plus className="h-4 w-4" />
                  {interpolate(dict.detail.quickCreateGroup, { query: trimmed })}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
