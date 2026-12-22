# Plan — `lista-de-compra` v2

Cross-platform local-first household shopping list and pantry inventory tracker. Source of truth for v2 phases across PRs.

---

## PR 1 — `feat/v2-scaffold-and-spec` (Monorepo, Governance, `spec/`, `web/` Core) ✅

- [x] Monorepo placeholders: `android/README.md`, `ios/README.md`
- [x] Governance & CI: `AGENTS.md`, `README.md`, `docs/DECISIONS.md`, `docs/PLAN.md`, `.gitignore`, `vercel.json`, `.github/workflows/ci.yml`, PR template, issue templates
- [x] Cross-platform spec: `spec/schema.json`, `spec/rules.md`, `spec/test-vectors.json`
- [x] `web/` workspace with pruned deps, Vite + Vitest + Tailwind v4 + PWA manifest/icons
- [x] Pure domain engine (`web/src/domain/*`), IndexedDB `ldc-v2` adapter (`web/src/storage/*`), bilingual `es`/`en` i18n (`web/src/i18n/*`)
- [x] Conformance test suite (`web/tests/spec-conformance.test.ts`) passing Ajv schema checks & all test vectors

**Verify:** `npm --prefix web test && npm --prefix web run build`

---

## PR 2 — `feat/v2-web-shopping` (Shopping Flow, Hardened Scanner & Recipients) ✅

- [x] Thin Zustand store (`web/src/store/useAppStore.ts`) with undo support & persistence error flag
- [x] Core components: native `<dialog>` `Modal`, accessible `UndoToast`, `ErrorBoundary`, `BarcodeScanner`, `QtyInput`, `PriceInput`, `CatalogAutocomplete`
- [x] Views: `Layout` (with 404 route), `HomeView`, `ListsView`, `ListDetailView` (flat + grouped by `Recipient`, `planned`/`in_progress`/`finished` with Edit mode & `stocktake` barrier warning, `ProductGroup` variant picker & materialization, finish checklist modal)
- [x] Store & shopping flow unit tests (`web/tests/store.test.ts`)

**Verify:** `npm --prefix web test && npm --prefix web run build`

---

## PR 3 — `feat/v2-web-inventory-trips-crud` (Inventory, Trips, CRUD, Backup & Diagnostics) ✅

- [x] `InventoryView`: Restock suggestions (`Por reponer`), expandable `ProductGroup` stock cards, `-1`/`+1`/exact adjust/`Marcar agotado (0)` with Undo, initial stock onboarding, activity history timeline drawer
- [x] `TripsView` & `TripDetailView`: multi-store trip grouping, consolidated totals, cross-store recipient breakdown
- [x] `CatalogView`: full soft-archive CRUD for Products (multi-barcode + store prices + `unitKind`), Product Groups, Stores, and Recipients (default guard)
- [x] `SettingsView`: `es`/`en` switcher, currency selector, selective JSON Export/Import (`settings_entities` / `history`, merge/replace, strict schema validation), storage & scanner diagnostics
- [x] Export/Import & Trips test suite (`web/tests/export-import.test.ts`)

**Verify:** `npm --prefix web test && npm --prefix web run build`

---

## Future (Out of Scope for v2)

- Native `android/` (Kotlin + Compose) implementing `spec/`
- Native `ios/` (Swift + SwiftUI) implementing `spec/`
- Optional `backend/` for multi-device sync and shared households
- Price history charts and purchase-cadence suggestion inference
