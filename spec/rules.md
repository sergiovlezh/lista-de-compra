# Lista de Compra — Shared Domain Specification (`v2.0`)

Authority hierarchy:
1. [`schema.json`](schema.json) — sole canonical structural contract (`schemaVersion: 2`).
2. [`test-vectors.json`](test-vectors.json) — sole canonical behavioral contract for pure domain logic.
3. This document — concise explanatory index linking rules to schema definitions and vector IDs.

All domain identifiers and enums are canonical and locale-independent. UI labels live exclusively in each platform's localization layer (e.g. `web/src/i18n/`).

---

## 1. Exact Integer Money & Quantities (`money`)

- **Prices:** integer minor units (`priceMinor`), representing exactly 2 decimal places (e.g. `$5,000.00` = `500000`).
- **Quantities:** controlled by `unitKind`:
  - `'unit'`: whole integer units (`1`, `2`, `3`, …). Price is per `1` unit.
  - `'weight'`: whole integer grams (`g`, e.g. `700`). Price is per `1 kg` (`1000 g`).
- **Line total formula (`computeLineTotalMinor`):**
  - If `unitPriceMinor === null`, return `null`.
  - If `unitKind === 'unit'`, return `qty * unitPriceMinor`.
  - If `unitKind === 'weight'`, return `Math.round((qty * unitPriceMinor) / 1000)`.
- **Historical snapshots:** `ListItem.unitPriceMinor` snapshots the price at add/scan/edit time. Updating `Product.pricesByStore` never retroactively alters finished lists.
- **Vectors:** `money-01` through `money-04`.

---

## 2. Lists, Items & Subtotals (`list`)

- **`StoreList.state`:** `'planned' | 'in_progress' | 'finished'`.
  - `planned`: edit `plannedQty`, add `Product` or `ProductGroup`.
  - `in_progress`: scan/add concrete `Product` items into `in_cart`; `plannedQty` is locked. First scan or check on a `planned` list transitions it automatically to `in_progress`.
  - `finished`: read-only by default; explicit Edit mode allows corrections while preserving `finishedAt` (so stock projection never resurrects items behind a later `stocktake`).
- **`ListItem.status`:** `'planned' | 'in_cart' | 'discarded'`.
  - Per `schema.json` `oneOf`, `kind: 'group'` placeholders can **only** have `status: 'planned' | 'discarded'`, `cartQty: 0`, and `includeInStock: false`. They never enter `in_cart`.
  - Manual checkbox toggle on a concrete `Product` row:
    - `planned` → `in_cart`: sets `cartQty = Math.max(1, plannedQty)`.
    - `in_cart` with `plannedQty > 0` → `planned`: resets `cartQty = 0`.
    - `in_cart` with `plannedQty === 0` (unplanned) → `discarded`: resets `cartQty = 0`.
  - Discard / restore moves between `'planned'` and `'discarded'` (resetting `cartQty = 0`).
- **Subtotals (`computeListTotals` & `computeRecipientSubtotals`):**
  - `planned`: sums `status === 'planned'` using `plannedQty`.
  - `in_progress`: returns both `inCartMinor` (`status === 'in_cart'` using `cartQty`) and `estimatedTotalMinor` (`inCartMinor` + remaining `status === 'planned'` using `plannedQty`).
  - `finished`: sums only `status === 'in_cart'` using `cartQty`.
  - Items with `unitPriceMinor === null` contribute `0` to the numeric sum and increment `missingPriceCount`.
- **Vectors:** `list-01` through `list-06`.

---

## 3. Barcode Scanning & `ProductGroup` Materialization (`scan`, `catalog`)

- **Variable-weight EAN-13 detection:** Barcodes matching `/^2\d{12}$/` (prefix `20–29`) are flagged as variable-weight store-printed barcodes so the UI can warn before saving them as permanent product aliases.
- **Autocomplete ranking (`searchCatalog`):** Accent-folded (NFD) substring match against active `Product` names, `barcodes`, and active `ProductGroup` names. Products carrying a price in the active `storeId` rank before unpriced products (never hidden unless user toggles store-only filter), with deterministic tie-break by lowercase name then `id`.
- **Deterministic scan resolution (`resolveScan`):**
  1. Look up `barcode` across all `Product.barcodes`:
     - Not found → `{ kind: 'unknown_barcode', barcode, isVariableWeight }`.
     - Found and `archived === true` → `{ kind: 'archived_product', productId }`.
  2. Active concrete row match on the list for `product.id` (excluding `discarded`):
     - Single match → increment `cartQty` by step (`1` for `'unit'`, default step for `'weight'`), set `status = 'in_cart'`, return `{ kind: 'incremented_product', itemId }`.
     - Multiple matches across recipients: if `preferredRecipientId` matches one, pick it; otherwise return `{ kind: 'disambiguate_recipient', productId, candidateItemIds }`.
  3. Open `ProductGroup` placeholder match (`kind === 'group'`, `status === 'planned'`, `plannedQty > 0`, `groupId === product.groupId`):
     - Single match (or disambiguated by `preferredRecipientId`): materialize a new concrete `ListItem` (`status: 'in_cart'`, `plannedQty: 0`, `cartQty: step`, `plannedGroupId: groupId`, `recipientId: placeholder.recipientId`), decrement the placeholder's remaining `plannedQty` by `step` (remove placeholder if remaining reaches `<= 0`).
     - Multiple matches across recipients with no preference → `{ kind: 'disambiguate_recipient', productId, candidateItemIds }`.
     - Multi-brand fulfillment: scanning a second brand from the same group repeats step 3 until the group placeholder is fully consumed, then increments the matching concrete row.
  4. Otherwise → add a new unplanned concrete row (`plannedQty: 0`, `cartQty: step`, `status: 'in_cart'`, `plannedGroupId: null`, `recipientId: defaultRecipientId`).
- **Vectors:** `scan-01` through `scan-06`, `catalog-01`, `catalog-02`.

---

## 4. Pure Derived Household Inventory (`inventory`)

- **Source stream for a `productId`:**
  1. **Synthetic `purchase` events:** From every non-archived `StoreList` where `state === 'finished'` and `finishedAt !== null`, for every `ListItem` with `kind === 'product'`, `productId === P`, `status === 'in_cart'`, `includeInStock === true`, and `cartQty > 0`: emit `{ id: 'purchase:' + list.id + ':' + item.id, type: 'purchase', quantity: item.cartQty, timestamp: list.finishedAt, seq: 0, listId: list.id, itemId: item.id }`.
  2. **Manual events:** Every `InventoryEvent` in `inventoryEvents` where `productId === P`.
- **Total ordering:** `(timestamp ASC, seq ASC, id ASC)`.
- **Fold semantics:**
  - `purchase`: `running += quantity`
  - `consume`: `running = Math.max(0, running - quantity)`
  - `adjust` (`mode: 'set'`): `running = Math.max(0, quantity)`
  - `adjust` (`mode: 'delta'`): `running = Math.max(0, running + quantity)`
  - `stocktake`: `running = Math.max(0, quantity)` (typically `0` for "Out of stock")
- **`stocktake` barrier rule (`isListBehindStocktake`):** A finished list's `finishedAt` is behind a product's latest `stocktake` checkpoint if `latestStocktakeTimestamp !== null && list.finishedAt < latestStocktakeTimestamp` (or equal timestamp with `seq > 0`). Editing that list item still recalculates the ledger deterministically (so it never resurrects stock past the checkpoint), and the UI surfaces a warning explaining why current stock did not change.
- **Group stock (`computeGroupStock`):** Sum of `computeStock` across all active (`!archived`) products with `groupId === G`. "Mark group out of stock" emits one `stocktake = 0` event per active product in the group.
- **Vectors:** `inventory-01` through `inventory-06`.

---

## 5. Restock Suggestions (`suggestions`)

- A product is **tracked** if it has at least one synthetic `purchase` event or manual `InventoryEvent`.
- **Standalone product suggestion:** `groupId === null && !archived && trackSuggestions && isTracked && stock === 0`.
- **`ProductGroup` suggestion:** `!archived && atLeastOneActiveMemberIsTracked && groupStock === 0`. Grouped products are never suggested individually.
- Each suggestion includes `onActiveList: boolean` (true if referenced by a `status === 'planned'` item on any non-archived `planned` or `in_progress` list).
- **Vectors:** `suggestions-01` through `suggestions-04`.

---

## 6. Soft-Archive & Export Invariants (`archive`, `export`)

- **Default `Recipient` guard:** Exactly one non-archived `Recipient` must have `isDefault === true`. Archiving the default recipient is rejected with `{ ok: false, code: 'cannot_archive_default_recipient' }` until another active recipient is promoted.
- **Historical integrity:** Archived `Store`, `Recipient`, `Product`, and `ProductGroup` remain resolvable by ID on existing lists and timelines, but are excluded from autocomplete and restock suggestions.
- **Archived finished list:** Archiving a `finished` list removes its synthetic `purchase` events from `computeStock`.
- **Selective JSON export (`ExportBundleV2`):** Supports `sections: ['settings_entities']`, `['history']`, or both. Import validates `schemaVersion === 2` strictly against `schema.json` and rejects legacy `v1` payloads.
- **Vectors:** `archive-01`, `archive-02`, `export-01`, `export-02`.
