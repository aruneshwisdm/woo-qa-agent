# Selector changes

When modifying `src/wordpress/selectors.ts`:

- Always update BOTH `checkout` (classic) and `blocksCheckout` (block editor) selector objects.
- `TARGET_SELECTOR_MAP` must combine both via `combine()` so the agent works with either checkout type.
- WooCommerce classic uses underscores (`#billing_first_name`), blocks uses hyphens (`#billing-first_name`).
- Update `tests/unit/planner.test.ts` if the resolved selector strings change.
