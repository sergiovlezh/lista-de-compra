# Lista de Compra — iOS (Planned)

Planned native iOS application (Swift, SwiftUI, SwiftData) implementing the shared cross-platform domain specification in [`../spec/`](../spec/):

- [`../spec/schema.json`](../spec/schema.json) — canonical data structures (`schemaVersion: 2`)
- [`../spec/test-vectors.json`](../spec/test-vectors.json) — executable conformance test cases
- [`../spec/rules.md`](../spec/rules.md) — domain rule index and invariants

Status: **Planned.** Web (`../web/`) is the active platform for v2. When iOS development starts, add the Xcode project directly in this directory and validate domain logic against `../spec/test-vectors.json`.
