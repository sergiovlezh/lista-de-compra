# Lista de Compra

Local-first household shopping list and pantry inventory tracker built as a cross-platform monorepo anchored on a single domain specification ([`spec/`](spec/)). Zero backend, zero accounts, installable PWA on desktop, Android, and iOS.

> **Monorepo revamp:** Clean-slate rebuild mirroring the `interval-timer` structure (`spec/`, `web/`, `android/`, `ios/`). Persists locally to IndexedDB (`lista-de-compra`, `schemaVersion: 1`); legacy `localStorage` data is not migrated.

---

## Key Features

- **3-state shopping lists:** `planned` (from home with estimated total), `in_progress` (at the store with continuous barcode scanning), and `finished` (read-only with explicit Edit mode).
- **3-state items with separate planned/cart quantities:** `planned`, `in_cart`, and `discarded` (struck through at bottom, restorable). Scan increments `cartQty` cleanly without off-by-one bugs.
- **Exact integer pricing & unit/weight support:** Prices stored at 2-decimal minor-unit precision; products can be tracked by whole units (`unit`) or whole grams (`weight`, priced per 1 kg — e.g. 700 g at \$5,000/kg = \$3,500).
- **Optional `ProductGroup` hierarchy:** Plan generic staples (e.g. "Milk" or "Whole Milk") and fulfill them with any linked concrete variant brand in-store. Concrete items always enter the cart tagged with the planned group origin.
- **Multi-store catalog & prices:** Products use UUIDs with optional multiple barcodes (supporting produce/bulk/manual items) and per-store last-known prices. Line items snapshot their purchase price so past receipts never mutate.
- **Recipient cost & stock splits (`Para quién` / `For whom`):** Tag items for "Nosotros", "Mamá", etc. Switch between flat scanning view and recipient-grouped subtotal view (flagging unpriced items).
- **Household inventory & restock suggestions:** Pure derived projection combining finished lists (`in_cart` + `includeInStock`) with manual `consume`, `adjust` (initial stock / corrections), and `stocktake = 0` ("Out of stock") checkpoints. Includes Undo and per-item activity history.
- **Shopping trips (`Salidas`):** Optional grouping of multiple store lists into one shopping trip with consolidated totals and cross-store recipient breakdowns.
- **Soft-archive CRUD:** Create, edit, archive, and restore Products, Product Groups, Stores, and Recipients without breaking historical lists.
- **Bilingual (`es`/`en`), PWA & selective JSON backup:** Extensible locale catalogs, installable Home Screen PWA, and selective export/import (entities/settings and/or history) validated against `spec/schema.json`.

---

## Platforms

| Platform | Tech Stack | Status | Notes |
| --- | --- | --- | --- |
| **Web** (`web/`) | React 18, Vite 5, TS 5, Tailwind v4, Zustand 5, Vitest | Active | Installable PWA, IndexedDB (`lista-de-compra`), deployed on Vercel |
| **Android** (`android/`) | Kotlin, Jetpack Compose, Material 3, Room | Planned | See [`android/README.md`](android/README.md) |
| **iOS** (`ios/`) | Swift, SwiftUI, SwiftData | Planned | See [`ios/README.md`](ios/README.md) |

---

## Repository Structure

```text
lista-de-compra/
├── spec/                  # Single source of truth (schema.json, test-vectors.json, rules.md)
├── web/                   # Active web PWA (domain/, storage/, store/, i18n/, components/, views/)
├── android/               # Planned native Android app placeholder
├── ios/                   # Planned native iOS app placeholder
└── docs/                  # Roadmap (PLAN.md) and ADRs (DECISIONS.md)
```

---

## Getting Started (Web)

```sh
npm --prefix web install
npm --prefix web test
npm --prefix web run dev
```

Build for production:

```sh
npm --prefix web run build
```

---

## Documentation

- [`spec/rules.md`](spec/rules.md) — cross-platform domain rules index
- [`spec/schema.json`](spec/schema.json) — canonical JSON Schema (`schemaVersion: 1`)
- [`spec/test-vectors.json`](spec/test-vectors.json) — executable conformance test cases
- [`docs/PLAN.md`](docs/PLAN.md) — phased roadmap
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — architectural decision records (ADRs)
- [`AGENTS.md`](AGENTS.md) — agent-facing repository guide
