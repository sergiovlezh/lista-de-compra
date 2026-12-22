## Summary
<!-- Briefly describe what this PR changes and why. Link related issues if any (e.g. Closes #123). -->

## Area
<!-- Mark all that apply -->
- [ ] `spec/`
- [ ] `web/`
- [ ] `android/`
- [ ] `ios/`
- [ ] `docs/`
- [ ] Translations / i18n
- [ ] CI / build

## Verification
- [ ] `npm --prefix web test` passes (includes `spec/schema.json` + `spec/test-vectors.json` conformance)
- [ ] `npm --prefix web run build` passes (`tsc -b && vite build`)
- [ ] Manually verified in browser / mobile PWA (for UI or scanner changes)

## Screenshots / Recordings (if UI changed)
<!-- Optional: attach before/after screenshots or a short recording -->

## Checklist
- [ ] Domain changes align with `spec/schema.json`, `spec/test-vectors.json`, and `spec/rules.md`
- [ ] UI strings are updated across all active locales (`web/src/i18n/es.ts`, `web/src/i18n/en.ts`)
- [ ] No unnecessary dependencies added
- [ ] No secrets or keys committed
- [ ] Docs (`README.md`, `AGENTS.md`, `docs/DECISIONS.md`) updated when relevant
