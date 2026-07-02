# WooCommerce QA Agent

AI-driven QA agent that uses Playwright + Claude to test WordPress/WooCommerce sites. It reads YAML flow definitions, plans selectors via a tiered system (cached → a11y → VLM → full LLM), executes actions, and evaluates results.

## Quick reference

```bash
pnpm test            # vitest run (unit tests)
pnpm run lint        # tsc --noEmit
pnpm run build       # tsup → dist/
pnpm run qa          # run the agent via tsx
```

## Architecture

```
src/
  core/        # agent loop, config, types (Zod schemas)
  ai/          # Claude client, prompt templates, a11y parser
  planner/     # 4-tier selector resolution (system1 cache → a11y → VLM → LLM)
  executor/    # Playwright actions (navigate, click, fill, select, etc.)
  evaluators/  # post-step checks (DOM diff, console, HTTP, visual diff)
  visual/      # pixel-diff baselines, VLM comparator, masking
  wordpress/   # WooCommerce selectors, WP domain helpers, wp-env integration
  memory/      # SQLite selector cache + element signatures
  reporter/    # console + JSON output
flows/         # YAML test flow definitions
tests/unit/    # vitest unit tests
```

## Key conventions

- **ESM-only** — `"type": "module"` in package.json. All imports use `.js` extensions.
- **Strict TypeScript** — `strict: true`, `NodeNext` module resolution.
- **Zod schemas** — runtime validation for flows, steps, configs. Types inferred via `z.infer<>`.
- **Selector resolution** — the planner tries 4 tiers in order: (0) cached signature, (1) a11y tree parse, (2) VLM screenshot, (3) full LLM. Cost increases per tier.
- **Dual checkout support** — `WOO_SELECTORS` has both `checkout` (classic shortcode `#billing_first_name`) and `blocksCheckout` (block editor `#billing-first_name`). `TARGET_SELECTOR_MAP` combines both.

## Environment

- `ANTHROPIC_API_KEY` — required for AI-powered planning tiers
- `WP_URL` — WordPress site URL (default: `http://localhost:8889`)
- SQLite DB at `./woo-qa-agent.db` caches selector signatures

## Testing with WordPress Playground

For quick manual testing without Docker, open WordPress Playground in a browser:
```
https://playground.wordpress.net/?plugin=woocommerce
```
The service worker scope URL (e.g. `scope:site-slug-here`) can be used to access the WP site directly. Use the WC REST API with nonce auth (`?rest_route=/wc/v3/...`) to set up products and payment gateways programmatically. See `playground-blueprint.json` for a reusable blueprint.
