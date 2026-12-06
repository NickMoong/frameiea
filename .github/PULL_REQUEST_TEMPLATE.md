## Summary

<!-- Describe what this PR changes and why. -->

## Related Issue

<!-- Closes #123 -->

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Documentation / Open-source readiness
- [ ] Refactor / Performance / Tests

## Checklist

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm test` (Vitest unit tests) passes
- [ ] `npm run build` succeeds
- [ ] `npm run test:e2e` (Playwright E2E tests) passes
- [ ] **EN / KO i18n parity:** All new UI copy is added to both `EN_MESSAGES` and `KO_MESSAGES` in `src/i18n/index.ts` (English default)
- [ ] **AUF v2 compatibility:** `.auf.json` (`formatVersion: 2`) backward compatibility and `.passthrough()` metadata preservation are intact
- [ ] Screenshots or screen recordings attached (if UI changed)
