# Testing

- Unit tests live in `tests/unit/` and use vitest.
- Run `pnpm test` before committing. Run `pnpm run lint` (tsc --noEmit) to type-check.
- Some visual-diff tests are skipped on systems without native SQLite (`better-sqlite3`). This is expected on WSL2.
- Tests should not require a running WordPress instance. Mock external dependencies.
