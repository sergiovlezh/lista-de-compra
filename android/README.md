# Lista de Compra — Android (Planned)

Planned native Android application (Kotlin, Jetpack Compose, Material 3, Room, DataStore) implementing the shared cross-platform domain specification in [`../spec/`](../spec/):

- [`../spec/schema.json`](../spec/schema.json) — canonical data structures (`schemaVersion: 2`)
- [`../spec/test-vectors.json`](../spec/test-vectors.json) — executable conformance test cases
- [`../spec/rules.md`](../spec/rules.md) — domain rule index and invariants

Status: **Planned.** Web (`../web/`) is the active platform for v2. When Android development starts, add Gradle project files directly in this directory and validate domain logic against `../spec/test-vectors.json`.
