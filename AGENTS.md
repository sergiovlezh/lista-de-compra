# AGENTS.md

## Overview

`lista-de-compra` is a local-first cross-platform monorepo (mirroring `interval-timer`) for household shopping lists, store pricing, recipient cost splits, and pantry inventory tracking.

- Active platform: **`web/`** (React 18 + Vite 5 + TypeScript 5 + Tailwind v4 + Zustand 5 + Vitest + PWA)
- Planned platforms: **`android/`**, **`ios/`** (placeholders pointing to `spec/`)
- Future (out of scope for v2): `backend/` for multi-device sync and shared households

## Repo & Branch Workflow

- Remote: `git@github.com:sergiovlezh/lista-de-compra.git`
- Default branch: `main` (PRs to `main` come from `dev`)
- Integration branch: `dev`
- Feature branches: `feat/<short-name>` off `dev`, PR back to `dev` (or stacked during multi-PR revamps)
- Deploy: Vercel builds `web/` from root `vercel.json` (`outputDirectory: web/dist`)

## Directory Map

```text
lista-de-compra/
├── spec/                  # Single source of truth across platforms
│   ├── schema.json        # Canonical structural contract (JSON Schema Draft 2020-12)
│   ├── test-vectors.json  # Canonical behavioral contract (executable pure-domain tests)
│   └── rules.md           # Explanatory index referencing schema & vector IDs
├── web/                   # Active web app (PWA, bilingual es/en)
│   ├── public/            # PWA manifest, favicon, app icons
│   ├── src/
│   │   ├── domain/        # Pure TS logic (NO React/Zustand/DOM imports)
│   │   ├── storage/       # IndexedDB adapter (ldc-v2) + v2 seed + validation
│   │   ├── store/         # Thin Zustand store + undo entry + error flags
│   │   ├── i18n/          # Extensible typed locale catalogs (es, en)
│   │   ├── components/    # Reusable UI (native <dialog>, BarcodeScanner, Qty/Price inputs)
│   │   └── views/         # Route-level views
│   └── tests/             # Vitest conformance & unit tests (validates ../spec/)
├── android/               # Planned native Android placeholder (README.md)
├── ios/                   # Planned native iOS placeholder (README.md)
└── docs/                  # Roadmap (PLAN.md) and ADRs (DECISIONS.md)
```

## Spec Authority Hierarchy

1. `spec/schema.json` — sole canonical data shape (`schemaVersion: 2`).
2. `spec/test-vectors.json` — sole canonical behavioral contract for pure domain operations.
3. `spec/rules.md` — concise explanatory reference linking to schema definitions and vector IDs.

Keep `spec/` strictly locale-agnostic: canonical machine identifiers in English; UI copy lives strictly in `web/src/i18n/`.

## Commands

Run all commands from repo root:

- `npm --prefix web install` — install web dependencies
- `npm --prefix web test` — run Vitest (Ajv schema check + `spec/test-vectors.json` conformance + unit tests)
- `npm --prefix web run dev` — Vite dev server (`http://localhost:5173`)
- `npm --prefix web run host` — Vite dev server exposed on LAN
- `npm --prefix web run build` — typecheck (`tsc -b`) + production build to `web/dist/`
- `npm --prefix web run preview` — serve `web/dist/` locally

## Key Domain Invariants

- **Clean-slate v2 storage:** IndexedDB `ldc-v2` with `schemaVersion: 2`. Do not read or migrate legacy `localStorage` `ldc:v1`.
- **Exact integer math:** Prices are integer minor units (`priceMinor`, 2 decimal places). Quantities use `unitKind: 'unit' | 'weight'`: whole units (`qty * priceMinor`) or whole grams (`Math.round((grams * priceMinor) / 1000)` where price is per `1 kg`).
- **`ProductGroup` never enters `in_cart`:** Only concrete `Product` items enter the cart. Fulfilling a planned `ProductGroup` creates/increments concrete rows tagged with `plannedGroupId`.
- **Pure derived inventory:** `computeStock(finishedLists, inventoryEvents)` derives purchases from `in_cart` + `includeInStock` items on finished, non-archived lists (anchored to `finishedAt`) plus manual `consume` / `adjust` / `stocktake` events ordered by `(timestamp, seq, id)`.
- **No unnecessary UI libraries:** Use native `<dialog>` for modals and native semantic HTML controls styled with Tailwind v4 `@theme` tokens (`#2D6A4F` / `#F4A261`).

## Conventions

- Keep `domain/` 100% pure (zero React, Zustand, or browser storage imports).
- Update `web/src/i18n/es.ts` and `web/src/i18n/en.ts` together when adding/changing UI copy. User-entered names (products, stores, recipients, trips) are never translated.
- Use relative imports within `web/src/` or `@/` pointing to `web/src/`.
- Do not commit secrets; `.env*` is gitignored except `.env.example`.
- Update `docs/DECISIONS.md` when changing architectural or domain decisions.
