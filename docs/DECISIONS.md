# Decisions

Lightweight ADRs. Each entry is a short tag (`D-NNN`) referenced from `docs/PLAN.md`, `spec/rules.md`, and commits.

Format per entry: **Context** / **Decision** / **Consequences**. Status: `accepted` | `superseded` | `rejected`.

---

## Initial Prototype ADRs

### D-001 — Single-page app, no router · status: superseded (by D-007)
Replaced by React Router for direct URLs and browser history.

### D-002 — Zustand over Redux or plain Context · status: accepted
Lightweight shared state with zero provider boilerplate. In the revamp, domain logic is extracted into pure modules under `web/src/domain/` and Zustand acts as a thin reactive wrapper over the persistence adapter.

### D-003 — Html5-QRCode for scanning · status: accepted
Single cross-browser library covering iOS Safari and Android Chrome. In the revamp, isolated behind `web/src/components/BarcodeScanner.tsx` so it can be swapped cleanly if needed, with fixes for `AudioContext` leaks, async teardown, continuous debounce mode, and error classification.

### D-004 — Tailwind v4 via Vite plugin · status: accepted
Zero JS config; theme tokens defined via `@theme` CSS variables in `web/src/index.css`.

### D-005 — Basket optional, store-list can stand alone · status: accepted
Evolved into `Trip` (`StoreList.tripId: string | null`).

### D-006 — Templates deferred · status: accepted
Restock suggestions from household inventory replace the need for manual templates.

### D-007 — React Router for deep linking · status: accepted
Direct URLs for lists, inventory, trips, catalog, and settings, including a catch-all 404 route.

### D-008 — shadcn/ui component library · status: superseded (by D-018)
Pruned in the revamp to reduce wrapper bloat; native `<dialog>` and semantic HTML controls replace 6 Radix packages, `cva`, and unused `tailwindcss-animate`.

### D-009 — List state machine (preparing/shopping/reviewed) · status: superseded (by D-016 / spec/rules.md)
Replaced with 3 clear states: `planned`, `in_progress`, and `finished` (read-only with explicit Edit mode).

### D-010 — Smart deduplication by barcode or exact name · status: superseded (by D-017)
Replaced by UUID-keyed `Product` with optional `barcodes[]`, per-recipient list row identity, and `ProductGroup` materialization.

### D-011 — Import/Export moved to Settings · status: accepted
Retained in `/settings`, upgraded to selective JSON bundles (`settings_entities` and/or `history`) validated against `spec/schema.json`.

### D-012 — Item quantity inline controls with modal delete · status: accepted
Retained and expanded with separate `plannedQty`/`cartQty`, whole-gram input for weight products, and Undo toast support.

---

## Monorepo Revamp & Household Inventory ADRs

### D-013 — Cross-platform monorepo with `spec/` authority hierarchy · status: accepted

**Context.** Project is expanding to mirror `interval-timer`: `web/` active first, `android/` and `ios/` planned next, and optional `backend/` later. The initial prototype suffered documentation drift across `AGENTS.md`, `README.md`, and code.

**Decision.** Restructure into `spec/`, `web/`, `android/`, `ios/`, and `docs/`. Enforce a strict authority hierarchy: `spec/schema.json` (canonical structure), `spec/test-vectors.json` (canonical pure-domain behavior), and `spec/rules.md` (explanatory index). Keep root `vercel.json` targeting `web/` (`outputDirectory: web/dist`) so deploys stay self-contained and rollback-safe.

**Consequences.**
- Any future Android/iOS client validates domain parity against `spec/test-vectors.json`.
- CI runs `npm --prefix web test` (Ajv schema check + test vectors) on every PR.

---

### D-014 — Clean-slate IndexedDB (`lista-de-compra`) + PWA + selective JSON backup · status: accepted

**Context.** A household inventory journal plus multi-store catalog risks hitting `localStorage`'s 5 MiB limit and stalls the main thread on synchronous `JSON.stringify` per tap. iOS Safari purges non-PWA browser storage after 7 days of inactivity.

**Decision.** Reset cleanly without migrating old `localStorage` data (`ldc:v1`). Persist state (`schemaVersion: 1`) to IndexedDB (`lista-de-compra`) behind an async adapter in `web/src/storage/`, call `navigator.storage.persist()`, ship a PWA manifest + icons, surface write errors in a persistent banner, and support selective JSON export/import validated by Ajv.

**Consequences.**
- Removes the 5 MiB cliff and silent `QuotaExceededError` data loss.
- Full portability across devices before any backend sync exists.
- Legacy `ldc:v1` stays untouched in `localStorage` for safe rollback.

---

### D-015 — Exact integer pricing (`priceMinor`) and unit/gram quantities · status: accepted

**Context.** IEEE-754 floating-point math causes drift across JS, Kotlin, and Swift (`0.1 + 0.2 !== 0.3`), breaking `stock === 0` restock checks and receipt subtotals. Produce/bulk items are weighed rather than counted as fractional units.

**Decision.** Store prices as integer minor units (`priceMinor`, 2 decimal places). Give products/groups `unitKind: 'unit' | 'weight'`: `'unit'` stores whole units priced per 1 unit; `'weight'` stores whole grams priced per 1 kg (`subtotal = Math.round((grams * priceMinor) / 1000)`). Snapshot `unitPriceMinor` onto every `ListItem`.

**Consequences.**
- Identical deterministic arithmetic on Web, Android, and iOS.
- Editing catalog prices never mutates historical receipt totals.

---

### D-016 — Pure derived inventory projection & `stocktake = 0` barrier · status: accepted

**Context.** Mutating a `currentStock` counter directly when editing finished lists risks double-counting or ghost stock. Conversely, letting an older receipt edit after confirming "out of stock (0)" resurrect stock breaks user trust.

**Decision.** Compute stock purely via `computeStock(finishedLists, inventoryEvents)`: finished, non-archived list items (`in_cart` + `includeInStock`) contribute synthetic `purchase` events anchored to `list.finishedAt`; manual events (`consume`, `adjust`, `stocktake`) are append-only. Sort deterministically by `(timestamp, seq, id)` and clamp `consume` to `max(0, running)` per step. `stocktake` acts as a timestamped barrier; editing a finished list older than a product's latest `stocktake` surfaces an explicit warning without resurrecting current stock.

**Consequences.**
- Editing or deleting finished lists recalculates stock with zero double-counting.
- Every balance is explainable via a chronological activity timeline.

---

### D-017 — `ProductGroup` never enters `in_cart`; multi-variant materialization · status: accepted

**Context.** Allowing abstract groups like "Milk" directly into `in_cart` leaves finished lists with no concrete `productId` for inventory and breaks when buying two different brands on one planned slot.

**Decision.** Enforce via `spec/schema.json` `oneOf` that `kind: 'group'` items only allow `status: 'planned' | 'discarded'` and `cartQty: 0`. Scanning or picking a concrete `Product` belonging to an open planned `ProductGroup` creates/increments a concrete row tagged with `plannedGroupId` and reduces the placeholder's remaining `plannedQty` (hiding the placeholder once fulfilled).

**Consequences.**
- Mixed-brand fulfillment (e.g., 1 Colanta + 1 Alquería for planned 2× Milk) works cleanly and sums to the group's inventory.
- Every `in_cart` item always references a concrete `Product`.

---

### D-018 — Native `<dialog>` & pruned dependency footprint · status: accepted

**Context.** The initial prototype carried 6 Radix packages, `class-variance-authority`, and an unimported `tailwindcss-animate` for trivial HTML controls (`<label>`, `<hr>`, `<input type="checkbox">`, `<select>`).

**Decision.** Remove all `@radix-ui/*`, `cva`, and `tailwindcss-animate`. Implement `Modal` using the native `<dialog>` element (`showModal()`, `closedby="any"` + Safari pointer-outside fallback, `overscroll-behavior: contain`) and `UndoToast` with a fixed accessible ARIA live region.

**Consequences.**
- Smaller bundle, zero dead CSS/animations, standard browser focus handling and Esc/back-gesture dismissal.
