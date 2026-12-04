# DTLX360 Frontend — repository instructions

## Test placement

- Keep application source in `src/`; do not create test or spec files alongside production source.
- Put unit tests in `tests/unit/`, mirroring the relative source directory. Example: `src/components/features/training/domain.ts` → `tests/unit/components/features/training/domain.test.ts`.
- Put integration tests in `tests/integration/` and browser E2E tests in `tests/e2e/`. Use `tests/fixtures/`, `tests/mocks/` and `tests/setup/` for reusable test support when needed.
- Import production code through existing aliases such as `@/lib/axios`; do not introduce deep relative imports into `src/`.
- Preserve meaningful assertions and use deterministic fixtures. Do not skip or weaken checks to make them pass.
- Keep Vitest discovery and TypeScript test coverage configured for the separate test tree. Run `pnpm typecheck`, `pnpm lint` and `pnpm test` when authorized; report failures and blocked checks explicitly.
- Do not modify generated API clients manually. Regenerate them from the OpenAPI contract when needed.
