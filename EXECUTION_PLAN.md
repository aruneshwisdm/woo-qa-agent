# QA Agent for WordPress/WooCommerce — Execution Plan

**Date:** 2026-07-02
**Reference:** [FEASIBILITY_REPORT.md](./FEASIBILITY_REPORT.md)

---

## Project Overview

Build an AI-driven QA agent that autonomously tests WordPress/WooCommerce sites using LinkedIn's System 1/System 2 architecture: deterministic Playwright replay for known paths, accessibility-tree LLM navigation for minor UI changes, and VLM screenshot analysis as the expensive fallback.

**Project name:** `woo-qa-agent`
**Language:** TypeScript (Node.js)
**Package manager:** pnpm

---

## Directory Structure

```
woo-qa-agent/
├── package.json
├── tsconfig.json
├── pnpm-lock.yaml
├── .env.example                    # ANTHROPIC_API_KEY, WP_URL, etc.
├── .env                            # local (gitignored)
├── README.md
│
├── src/
│   ├── index.ts                    # CLI entry point
│   ├── cli.ts                      # Commander-based CLI definition
│   │
│   ├── core/
│   │   ├── agent.ts                # Main orchestrator — runs a flow end-to-end
│   │   ├── types.ts                # Shared types: FlowDefinition, Step, EvalResult, etc.
│   │   └── config.ts               # Loads .env + YAML config, merges defaults
│   │
│   ├── planner/
│   │   ├── planner.ts              # Planner interface + tier routing logic
│   │   ├── system1-replay.ts       # Tier 0: Deterministic replay from cached selectors
│   │   ├── a11y-planner.ts         # Tier 1: Accessibility tree + text LLM
│   │   └── vlm-planner.ts          # Tier 2/3: Screenshot + VLM (Sonnet/Opus)
│   │
│   ├── executor/
│   │   ├── executor.ts             # Playwright browser lifecycle + action dispatch
│   │   ├── actions.ts              # Action implementations: click, fill, navigate, etc.
│   │   └── screenshot.ts           # Screenshot capture, resize, optimization
│   │
│   ├── evaluators/
│   │   ├── evaluator.ts            # Evaluator interface + pipeline runner
│   │   ├── dom-diff.ts             # Compare DOM before/after, detect WP errors
│   │   ├── console-monitor.ts      # JS errors, PHP notices, REST API errors
│   │   ├── http-monitor.ts         # Network request validation, status codes
│   │   ├── visual-diff.ts          # (Phase 2) Screenshot comparison via pixelmatch
│   │   └── state-machine.ts        # (Phase 2) WooCommerce order state validation
│   │
│   ├── memory/
│   │   ├── cache.ts                # SQLite-backed replay cache
│   │   ├── signatures.ts           # Element signature computation + matching
│   │   └── db.ts                   # SQLite schema, migrations, queries
│   │
│   ├── ai/
│   │   ├── client.ts               # Claude API client wrapper (handles tiered model selection)
│   │   ├── prompts.ts              # Prompt templates for planner, evaluator, recorder
│   │   └── a11y-parser.ts          # Parse Playwright accessibility tree → structured format
│   │
│   ├── reporter/
│   │   ├── reporter.ts             # Reporter interface
│   │   ├── console-reporter.ts     # CLI output with colors/tables
│   │   ├── json-reporter.ts        # Machine-readable JSON output
│   │   └── html-reporter.ts        # (Phase 2) HTML report with embedded screenshots
│   │
│   └── wordpress/
│       ├── domain.ts               # WP/Woo domain knowledge constants
│       ├── order-states.ts         # WooCommerce order state machine definition
│       ├── selectors.ts            # Common WP/Woo semantic selectors
│       └── wp-env.ts               # wp-env lifecycle management (start/stop/reset)
│
├── flows/
│   ├── guest-checkout.yaml         # Flow: Guest checkout end-to-end
│   ├── logged-in-checkout.yaml     # Flow: Authenticated checkout
│   ├── account-lifecycle.yaml      # Flow: Register → Login → View Orders
│   ├── admin-product-crud.yaml     # Flow: Admin creates product → verify frontend
│   └── admin-order-mgmt.yaml       # Flow: Admin processes order → status change
│
├── tests/
│   ├── unit/
│   │   ├── signatures.test.ts      # Element signature computation tests
│   │   ├── a11y-parser.test.ts     # Accessibility tree parsing tests
│   │   ├── planner.test.ts         # Tier routing logic tests
│   │   └── evaluators.test.ts      # Evaluator pipeline tests
│   │
│   └── integration/
│       ├── replay-cache.test.ts    # SQLite cache round-trip tests
│       └── executor.test.ts        # Playwright action execution tests
│
├── fixtures/
│   ├── a11y-trees/                 # Saved accessibility tree snapshots for tests
│   ├── screenshots/                # Baseline screenshots for visual diff
│   └── dom-snapshots/              # Saved DOM states for evaluator tests
│
└── scripts/
    ├── setup-wp.sh                 # One-command WP + WooCommerce environment setup
    └── seed-data.sh                # Populate WooCommerce with test products/orders
```

---

## Phase 1: Foundation (Days 1-5)

### Sprint Goal
Project scaffolding, Playwright working against a real WooCommerce site, and the semantic flow parser that reads YAML flow definitions.

### Day 1-2: Project Scaffolding

**Tasks:**
1. Initialize project with pnpm, TypeScript, ESLint, Vitest
2. Install core dependencies
3. Set up wp-env with WooCommerce
4. Verify Playwright can open WP site and take a screenshot

**Dependencies to install:**
```json
{
  "dependencies": {
    "@anthropic-ai/sdk": "^1.x",
    "playwright": "^1.50",
    "better-sqlite3": "^11.x",
    "commander": "^13.x",
    "yaml": "^2.x",
    "zod": "^3.x",
    "chalk": "^5.x",
    "pixelmatch": "^6.x",
    "pngjs": "^7.x"
  },
  "devDependencies": {
    "typescript": "^5.7",
    "vitest": "^3.x",
    "@types/better-sqlite3": "^7.x",
    "@types/node": "^22.x",
    "@wordpress/env": "^10.x",
    "tsup": "^8.x"
  }
}
```

**wp-env setup (`.wp-env.json`):**
```json
{
  "core": "WordPress/WordPress#6.8",
  "plugins": [
    "https://downloads.wordpress.org/plugin/woocommerce.latest-stable.zip"
  ],
  "config": {
    "WP_DEBUG": true,
    "WP_DEBUG_LOG": true,
    "SCRIPT_DEBUG": true
  },
  "port": 8889
}
```

**Deliverables:**
- [ ] `pnpm dev` compiles TypeScript
- [ ] `pnpm wp:start` launches WP + WooCommerce via wp-env
- [ ] `pnpm wp:seed` creates test products and a test user
- [ ] Playwright can navigate to `http://localhost:8889/shop` and screenshot

**Acceptance test:**
```bash
pnpm wp:start && pnpm wp:seed
npx playwright test --headed  # opens browser, navigates to /shop, takes screenshot
```

---

### Day 3-5: Core Types + Flow Parser + Basic Executor

**Tasks:**
1. Define core types (`src/core/types.ts`)
2. Build YAML flow parser
3. Build basic Playwright executor that reads a flow and executes actions
4. Implement action handlers: `navigate`, `click`, `fill`, `select`, `verify_text`, `verify_element`, `wait`

**Core Types:**
```typescript
// src/core/types.ts

export interface FlowDefinition {
  name: string;
  description: string;
  tags: string[];                    // e.g., ["checkout", "critical", "guest"]
  preconditions: Precondition[];     // setup steps (e.g., "cart has items")
  steps: Step[];
  postconditions: Postcondition[];   // expected end state
}

export interface Step {
  id: string;                        // e.g., "step-3"
  action: ActionType;
  target: string;                    // semantic description: "Add to Cart button"
  value?: string;                    // for fill actions
  expect?: string;                   // for verify actions
  timeout?: number;                  // override default timeout (ms)
  critical?: boolean;                // if true, fail entire flow on step failure
}

export type ActionType =
  | 'navigate'
  | 'click'
  | 'fill'
  | 'select'
  | 'hover'
  | 'scroll'
  | 'verify_text'
  | 'verify_element'
  | 'verify_url'
  | 'wait'
  | 'screenshot';

export interface StepResult {
  stepId: string;
  status: 'passed' | 'failed' | 'skipped';
  plannerTier: 0 | 1 | 2 | 3;       // which tier resolved the element
  selector?: string;                 // actual selector used
  duration: number;                  // ms
  screenshot?: string;               // path to screenshot on failure
  error?: string;
}

export interface FlowResult {
  flowName: string;
  status: 'passed' | 'failed' | 'error';
  steps: StepResult[];
  evaluations: EvalResult[];
  duration: number;
  cost: CostBreakdown;
}

export interface EvalResult {
  evaluator: string;
  passed: boolean;
  details: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
}

export interface CostBreakdown {
  inputTokens: number;
  outputTokens: number;
  screenshotsAnalyzed: number;
  estimatedCostUsd: number;
}

export interface ElementSignature {
  tag: string;
  role?: string;
  name?: string;                     // accessible name
  text?: string;                     // visible text (truncated)
  ariaLabel?: string;
  testId?: string;
  classes?: string[];                // filtered to semantic classes only
  positionHash?: string;             // rough position bucket
  parentContext?: string;            // parent landmark/region
}
```

**Example Flow Definition (`flows/guest-checkout.yaml`):**
```yaml
name: guest-checkout
description: Complete checkout as a guest user with a simple product
tags: [checkout, critical, guest, revenue]

preconditions:
  - type: product_exists
    product:
      name: "Test Simple Product"
      price: 19.99
      stock: 100

steps:
  - id: nav-shop
    action: navigate
    target: /shop

  - id: click-add-to-cart
    action: click
    target: Add to Cart button for "Test Simple Product"
    critical: true

  - id: verify-cart-notice
    action: verify_text
    target: view cart link or "has been added to your cart" notice

  - id: nav-cart
    action: navigate
    target: /cart

  - id: verify-cart-item
    action: verify_text
    target: "Test Simple Product" in cart table
    expect: "Test Simple Product"

  - id: verify-cart-total
    action: verify_text
    target: cart total
    expect: "19.99"

  - id: click-checkout
    action: click
    target: Proceed to Checkout button
    critical: true

  - id: fill-first-name
    action: fill
    target: Billing First Name field
    value: "Test"

  - id: fill-last-name
    action: fill
    target: Billing Last Name field
    value: "Customer"

  - id: fill-address
    action: fill
    target: Billing Street Address field
    value: "123 Test Street"

  - id: fill-city
    action: fill
    target: Billing City field
    value: "Test City"

  - id: fill-postcode
    action: fill
    target: Billing Postcode field
    value: "10001"

  - id: fill-phone
    action: fill
    target: Billing Phone field
    value: "5551234567"

  - id: fill-email
    action: fill
    target: Billing Email field
    value: "test@example.com"

  - id: select-country
    action: select
    target: Billing Country dropdown
    value: "United States (US)"

  - id: select-state
    action: select
    target: Billing State dropdown
    value: "New York"

  - id: click-place-order
    action: click
    target: Place Order button
    critical: true
    timeout: 30000

  - id: verify-order-received
    action: verify_text
    target: order confirmation page
    expect: "Order received"
    critical: true

  - id: verify-order-number
    action: verify_element
    target: order number on confirmation page

postconditions:
  - type: order_created
    status: processing
  - type: url_contains
    value: /checkout/order-received/
```

**Deliverables:**
- [ ] YAML parser loads and validates flow files using Zod
- [ ] Executor opens browser, runs through steps sequentially
- [ ] Each action type has a working handler
- [ ] `pnpm qa run flows/guest-checkout.yaml` executes end-to-end (using hardcoded selectors for now)
- [ ] Step results are collected with timing data

---

## Phase 2: System 1 — Deterministic Replay (Days 6-12)

### Sprint Goal
Element signature engine that records selectors on first run and replays them deterministically on subsequent runs. This is the "free" tier that avoids all LLM costs.

### Day 6-8: Element Signature Engine

**Tasks:**
1. Implement `ElementSignature` computation from a Playwright `Locator`
2. Build signature matching algorithm (weighted score across fields)
3. Implement signature storage in SQLite

**Signature Matching Algorithm:**
```
Score = weighted sum of:
  - role match:      0.30 (ARIA role)
  - name match:      0.25 (accessible name)
  - text match:      0.20 (visible text, fuzzy)
  - tag match:       0.10 (element tag)
  - parent context:  0.10 (parent landmark)
  - position match:  0.05 (rough position bucket)

Threshold: score >= 0.85 → use cached selector (System 1)
           score >= 0.60 → try cached selector with a11y tree verify (System 1.5)
           score <  0.60 → fall through to System 2
```

**SQLite Schema:**
```sql
CREATE TABLE replay_cache (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  flow_name       TEXT NOT NULL,
  step_id         TEXT NOT NULL,
  target_desc     TEXT NOT NULL,         -- semantic description from YAML
  selector        TEXT NOT NULL,         -- Playwright selector that worked
  signature       TEXT NOT NULL,         -- JSON ElementSignature
  last_used       TEXT NOT NULL,         -- ISO timestamp
  use_count       INTEGER DEFAULT 1,
  fail_count      INTEGER DEFAULT 0,
  created_at      TEXT NOT NULL,
  UNIQUE(flow_name, step_id)
);

CREATE TABLE run_history (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  flow_name       TEXT NOT NULL,
  started_at      TEXT NOT NULL,
  finished_at     TEXT,
  status          TEXT NOT NULL,          -- passed | failed | error
  steps_total     INTEGER,
  steps_passed    INTEGER,
  tier0_hits      INTEGER DEFAULT 0,     -- System 1 cache hits
  tier1_hits      INTEGER DEFAULT 0,     -- A11y tree hits
  tier2_hits      INTEGER DEFAULT 0,     -- VLM hits
  cost_usd        REAL DEFAULT 0,
  result_json     TEXT                   -- full FlowResult as JSON
);

CREATE TABLE element_snapshots (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  flow_name       TEXT NOT NULL,
  step_id         TEXT NOT NULL,
  run_id          INTEGER REFERENCES run_history(id),
  dom_snippet     TEXT,                  -- surrounding DOM context
  a11y_snippet    TEXT,                  -- accessibility tree excerpt
  screenshot_path TEXT,
  created_at      TEXT NOT NULL
);
```

### Day 9-10: System 1 Replay Logic

**Tasks:**
1. On step execution: check replay_cache for matching (flow_name, step_id)
2. If found: compute current page signature, compare with cached signature
3. If match score >= 0.85: use cached selector directly
4. If action succeeds: update `last_used`, increment `use_count`
5. If action fails: increment `fail_count`, fall through to next tier

**Key design decision:** Signatures are per-(flow, step), not global. The same button ("Add to Cart") may have different selectors on different pages, so we cache per-context.

### Day 11-12: First-Run Recording

**Tasks:**
1. On first run (no cache entry): executor finds element using hardcoded WP selectors from `wordpress/selectors.ts`
2. After successful action: compute signature + record to SQLite
3. Build `selectors.ts` with common WooCommerce selectors:

```typescript
// src/wordpress/selectors.ts
export const WOO_SELECTORS = {
  shop: {
    addToCart: (productName: string) =>
      `button[data-product_name="${productName}"], .add_to_cart_button:has-text("${productName}")`,
    viewCart: '.added_to_cart, a:has-text("View cart")',
    productLink: (name: string) => `a.woocommerce-loop-product__link:has-text("${name}")`,
  },
  cart: {
    proceedToCheckout: '.checkout-button, a:has-text("Proceed to checkout")',
    updateCart: 'button[name="update_cart"]',
    removeItem: '.remove',
    couponField: '#coupon_code',
    applyCoupon: 'button[name="apply_coupon"]',
    cartTotal: '.order-total .amount',
  },
  checkout: {
    firstName: '#billing_first_name',
    lastName: '#billing_last_name',
    address1: '#billing_address_1',
    city: '#billing_city',
    postcode: '#billing_postcode',
    phone: '#billing_phone',
    email: '#billing_email',
    country: '#billing_country',
    state: '#billing_state',
    placeOrder: '#place_order',
    orderReceived: '.woocommerce-order-received, .entry-title:has-text("Order received")',
  },
  // ... blocks checkout variants, admin selectors, etc.
} as const;
```

**Deliverables:**
- [ ] First run of guest-checkout: succeeds using hardcoded selectors, records all signatures
- [ ] Second run: 100% cache hits (System 1), zero LLM calls
- [ ] Cache stats printed: "12/12 steps replayed from cache ($0.00)"
- [ ] `pnpm qa cache --stats` shows cache hit rates

---

## Phase 3: System 1.5 — Accessibility Tree Navigation (Days 13-17)

### Sprint Goal
When cached selectors fail (UI changed), fall back to the accessibility tree + text LLM before using expensive VLM screenshots.

### Day 13-14: Accessibility Tree Parser

**Tasks:**
1. Implement `page.accessibility.snapshot()` capture
2. Build parser that converts raw a11y tree to structured format
3. Implement tree pruning (remove invisible/decorative nodes) to keep token count low
4. Build serializer that outputs a compact text representation (~2-5KB)

**A11y tree output format (sent to LLM):**
```
[page] "Shop – My WooCommerce Store"
  [navigation] "Main Navigation"
    [link] "Home"
    [link] "Shop"
    [link] "Cart"
    [link] "My Account"
  [main]
    [heading level=1] "Shop"
    [list] "Products"
      [listitem]
        [link] "Blue T-Shirt"
        [text] "$19.99"
        [button] "Add to cart"
      [listitem]
        [link] "Red Hoodie"
        [text] "$49.99"
        [button] "Add to cart"
    [navigation] "Pagination"
      [link] "1"
      [link] "2"
      [link] "Next"
```

### Day 15-16: A11y Planner (Text LLM)

**Tasks:**
1. Build prompt template for a11y-based element finding
2. Integrate Claude Haiku 4.5 (cheap, fast, no vision needed)
3. Parse LLM response to Playwright selector
4. Implement confidence scoring + fallback to VLM

**Prompt template:**
```
You are a test automation agent. Given this accessibility tree of a web page,
find the element matching the description and return a Playwright selector.

Page accessibility tree:
{a11y_tree}

Find element: "{step.target}"
Context: Step {step.id} of flow "{flow.name}" — {flow.description}

Return ONLY a JSON object:
{
  "selector": "getByRole('button', { name: 'Add to cart' })",
  "confidence": 0.95,
  "reasoning": "Found button with exact text match in product listing"
}
```

### Day 17: Tier Routing Logic

**Tasks:**
1. Implement the full tier cascade in `planner.ts`:
   ```
   Tier 0 (System 1) → cache hit, signature match ≥ 0.85
     ↓ miss
   Tier 1 (System 1.5) → a11y tree + Haiku
     ↓ miss or low confidence
   Tier 2 (System 2) → screenshot + Sonnet (Phase 4)
     ↓ miss
   Tier 3 (System 2+) → screenshot + Opus (Phase 4)
     ↓ miss
   FAIL → report step as unresolvable
   ```
2. Log tier used per step for cost tracking
3. On success at any tier: update/create cache entry for future System 1 replay

**Deliverables:**
- [ ] When a WooCommerce selector changes (e.g., theme switch), a11y planner finds the element
- [ ] Cost per a11y resolution: ~$0.001 (Haiku, ~500 input tokens, ~50 output tokens)
- [ ] Successful a11y finds are cached → next run uses System 1 again
- [ ] `pnpm qa run --verbose` shows tier decisions per step

---

## Phase 4: System 2 — VLM Planning (Days 18-22)

### Sprint Goal
Screenshot-based VLM fallback for when both cache and a11y tree fail (e.g., canvas elements, heavily styled custom themes, image-based buttons).

### Day 18-19: Screenshot Optimization + VLM Client

**Tasks:**
1. Build screenshot capture with configurable resolution
2. Implement image resizing/optimization to minimize token cost
3. Configure Claude Sonnet 4.6 vision client
4. Build VLM planner prompt with screenshot + DOM context

**Screenshot strategy:**
- Capture at 1280x720 (standard viewport) → ~1,500-2,000 tokens
- If element not found: capture at 1920x1080 for more detail → ~3,000 tokens
- Annotate screenshot with numbered regions for grounding

**VLM Prompt template:**
```
You are a QA agent testing a WordPress/WooCommerce website.
You need to find a specific UI element to interact with.

Current page screenshot: [image]

Simplified DOM structure:
{dom_summary}

Find element: "{step.target}"
Action to perform: {step.action}
Context: Testing "{flow.name}" — this is step {step.id}

Return ONLY a JSON object:
{
  "selector": "css=#place_order",
  "fallback_selector": "button:has-text('Place order')",
  "confidence": 0.90,
  "reasoning": "Found the Place Order button at bottom of checkout form"
}
```

### Day 20-21: VLM Integration + Two-Stage Verification

**Tasks:**
1. Integrate VLM into tier cascade
2. Implement two-stage verification (LinkedIn pattern):
   - **Stage 1 (Detect):** VLM finds element and suggests selector
   - **Stage 2 (Validate):** After action, verify the expected change occurred
3. If VLM selector works → cache for future System 1 replay

### Day 22: Diagnosis Mode (Opus Tier)

**Tasks:**
1. When a step fails across all tiers, invoke Opus for diagnosis
2. Opus receives: screenshot, DOM, a11y tree, flow context, step history
3. Opus produces: bug report draft with root cause analysis
4. Saves full diagnostic bundle (screenshots, traces, logs)

**Deliverables:**
- [ ] VLM can find elements that a11y tree missed
- [ ] Two-stage verification catches hallucinated selectors
- [ ] Failed steps produce diagnostic bundles
- [ ] Cost tracking per VLM call logged

---

## Phase 5: Evaluators (Days 23-27)

### Sprint Goal
Multi-evaluator pipeline that runs after each step and at flow completion, catching issues beyond simple pass/fail.

### Day 23-24: DOM Diff Evaluator

**Tasks:**
1. Capture DOM snapshot before and after each action
2. Compare snapshots: detect unexpected changes, missing elements, new error messages
3. WordPress-specific checks:
   - PHP warnings/notices in page output (`<b>Warning</b>:`, `<b>Notice</b>:`)
   - WP error divs (`.wp-die-message`, `#error-page`)
   - WooCommerce error notices (`.woocommerce-error`)
   - Admin notices (`.notice-error`, `.notice-warning`)

**DOM Diff output:**
```typescript
interface DomDiffResult {
  addedElements: string[];          // new elements that appeared
  removedElements: string[];        // elements that disappeared
  changedText: TextChange[];        // text content changes
  wpErrors: WpError[];              // WordPress-specific errors found
  wooNotices: WooNotice[];          // WooCommerce notices
  unexpectedChanges: string[];      // changes outside expected area
}
```

### Day 25: Console + HTTP Monitors

**Tasks:**
1. **Console Monitor:** Listen to `page.on('console')` and `page.on('pageerror')`
   - Capture JS errors, uncaught exceptions
   - Filter noise (known harmless warnings from WP core)
   - Flag PHP errors that appear in console (REST API 500 responses)

2. **HTTP Monitor:** Listen to `page.on('response')`
   - Flag 4xx/5xx responses
   - Check WooCommerce REST API calls return expected status codes
   - Monitor payment gateway API calls (Stripe, PayPal sandbox)
   - Track slow responses (> 3s)

### Day 26-27: Evaluator Pipeline Runner

**Tasks:**
1. Build pipeline that runs all evaluators after each step
2. Aggregate results with severity levels
3. Implement two-stage bug verification:
   - **Detect:** Evaluator flags an issue
   - **Validate:** Re-run check or send to LLM for confirmation
   - Only report if both stages agree (precision over recall)
4. Build evaluator result format for reporter

```typescript
// src/evaluators/evaluator.ts
export interface Evaluator {
  name: string;
  runAfterStep(context: StepContext): Promise<EvalResult[]>;
  runAfterFlow(context: FlowContext): Promise<EvalResult[]>;
}

export async function runEvaluatorPipeline(
  evaluators: Evaluator[],
  context: StepContext
): Promise<EvalResult[]> {
  const results = await Promise.all(
    evaluators.map(e => e.runAfterStep(context))
  );
  return results.flat().sort((a, b) =>
    severityOrder(b.severity) - severityOrder(a.severity)
  );
}
```

**Deliverables:**
- [ ] DOM diff catches PHP warnings injected into page
- [ ] Console monitor flags JS errors during checkout
- [ ] HTTP monitor catches failed REST API calls
- [ ] Pipeline produces aggregated eval results per step
- [ ] Two-stage verification filters false positives

---

## Phase 6: CLI + Reporter + Polish (Days 28-32)

### Sprint Goal
Polished CLI tool with clear output, JSON reports, and cost tracking.

### Day 28-29: CLI with Commander

**Commands:**
```bash
# Run a single flow
pnpm qa run flows/guest-checkout.yaml

# Run all flows
pnpm qa run --all

# Run flows by tag
pnpm qa run --tag critical
pnpm qa run --tag checkout

# Run with options
pnpm qa run flows/guest-checkout.yaml \
  --headed                    # show browser
  --verbose                   # show tier decisions per step
  --screenshot-on-failure     # capture screenshots on step failure (default: true)
  --screenshot-all            # capture screenshots on every step
  --max-tier 1                # limit to System 1 only (no AI cost)
  --wp-url http://localhost:8889

# Cache management
pnpm qa cache --stats         # show cache hit rates
pnpm qa cache --clear         # clear replay cache
pnpm qa cache --export        # export cache for sharing

# Environment management
pnpm qa env --start           # start wp-env
pnpm qa env --stop            # stop wp-env
pnpm qa env --reset           # reset to clean state + reseed data
pnpm qa env --status          # check wp-env health

# Reports
pnpm qa report --last         # show last run results
pnpm qa report --history 10   # show last 10 runs
pnpm qa report --cost         # show cumulative cost breakdown
```

### Day 30: Console Reporter

**CLI output format:**
```
┌──────────────────────────────────────────────┐
│  WooQA Agent v0.1.0                          │
│  Flow: guest-checkout                        │
│  Site: http://localhost:8889                  │
└──────────────────────────────────────────────┘

  ✓ nav-shop              navigate /shop                    [cache]    142ms
  ✓ click-add-to-cart      click "Add to Cart"              [cache]    891ms
  ✓ verify-cart-notice     verify "added to cart"           [cache]    203ms
  ✓ nav-cart               navigate /cart                   [cache]    178ms
  ✓ verify-cart-item       verify "Test Simple Product"     [cache]    156ms
  ✓ verify-cart-total      verify "19.99"                   [cache]    134ms
  ✓ click-checkout         click "Proceed to Checkout"      [a11y]    1204ms
  ✓ fill-first-name        fill "Billing First Name"        [cache]    267ms
  ✓ fill-last-name         fill "Billing Last Name"         [cache]    245ms
  ✓ fill-address           fill "Street Address"            [cache]    312ms
  ✓ fill-city              fill "City"                      [cache]    198ms
  ✓ fill-postcode          fill "Postcode"                  [cache]    187ms
  ✓ fill-phone             fill "Phone"                     [cache]    176ms
  ✓ fill-email             fill "Email"                     [cache]    201ms
  ✓ select-country         select "United States"           [cache]    834ms
  ✓ select-state           select "New York"                [cache]    423ms
  ✓ click-place-order      click "Place Order"              [cache]   4521ms
  ✓ verify-order-received  verify "Order received"          [cache]    312ms

  Evaluations:
    ✓ DOM Diff:        No unexpected changes
    ✓ Console:         No JS errors
    ✓ HTTP:            All requests 2xx (47 requests)
    ⚠ HTTP:            Slow response: /wp-admin/admin-ajax.php (3.2s)

  ──────────────────────────────────────
  Result:    PASSED (18/18 steps)
  Duration:  11.2s
  Tiers:     cache: 17 | a11y: 1 | vlm: 0
  Cost:      $0.001 (1 Haiku call)
  ──────────────────────────────────────
```

### Day 31: JSON Reporter + Run History

**Tasks:**
1. JSON output for CI/CD consumption
2. Run history stored in SQLite
3. Cost tracking across runs
4. Trend reporting (pass rate over time, cache hit rate over time)

### Day 32: Integration Testing + Documentation

**Tasks:**
1. Run all 5 flows end-to-end against fresh WooCommerce install
2. Test with 2-3 different themes (Storefront, Astra, GeneratePress)
3. Write README with setup instructions
4. Document flow YAML format
5. Record demo (optional)

**Deliverables:**
- [ ] `pnpm qa run --all` passes 5/5 flows on Storefront theme
- [ ] Cache hit rate > 90% on second run
- [ ] JSON report output for CI consumption
- [ ] Cost report shows per-run and cumulative costs
- [ ] README with quickstart guide

---

## Phase 2 Roadmap (Post-MVP, Weeks 7-12)

### Phase 2A: Visual Diff Evaluator (Week 7-8)
- Integrate `pixelmatch` for baseline screenshot comparison
- Build baseline management (save/update/approve baselines)
- Configure tolerance thresholds (ignore anti-aliasing, font rendering)
- WordPress-specific: ignore dynamic content areas (ads, timestamps, CAPTCHA)

### Phase 2B: WooCommerce State Machine Evaluator (Week 8-9)
- Define order state machine: `pending → processing → on-hold → completed → cancelled → refunded → failed`
- Verify state transitions via WooCommerce REST API after order actions
- Check email notifications fired per state change
- Validate stock levels adjusted correctly

### Phase 2C: GitHub Actions Integration (Week 9-10)
- Workflow: run on push to main, on PR, and on schedule (every 30 min)
- Artifact upload: screenshots, traces, JSON reports
- PR comment with test results summary
- Failure notification via Slack webhook

### Phase 2D: Automated Bug Filing (Week 10-11)
- On confirmed bug: create GitHub Issue with:
  - Bug description (LLM-generated from eval results)
  - Reproduction steps (flow definition + step that failed)
  - Screenshots (before/after)
  - Playwright trace file
  - Environment info (WP version, Woo version, theme, plugins)
- Dedup: check if similar issue already exists before creating

### Phase 2E: Test Recorder (Week 11-12)
- Browser extension or Playwright codegen wrapper
- Record user interactions → generate YAML flow definition
- LLM converts raw events to semantic steps
- Human review + edit before saving

---

## Phase 3 Roadmap (Weeks 13-20)

### Phase 3A: Plugin Conflict Detection
- Matrix testing: run flows with different plugin combinations
- Detect which plugin activation breaks which flow
- Common conflict patterns database
- Report: "Plugin X breaks checkout when Plugin Y is active"

### Phase 3B: Multi-Theme Testing
- Run same flows across different themes
- Theme-aware selector adaptation
- Theme-specific visual baselines
- Report cross-theme compatibility

### Phase 3C: Exploratory Testing
- Agent autonomously navigates the site with a goal
- Discovers untested paths and edge cases
- Reports unusual behavior, broken links, console errors
- Builds new flow definitions from exploration

### Phase 3D: WooCommerce Blocks Support
- Separate flow variants for Blocks-based checkout
- Block-specific selectors and signatures
- Handle classic ↔ blocks migration testing

---

## Key Technical Decisions

| Decision | Choice | Rationale |
|---|---|---|
| **Language** | TypeScript | Playwright native, type safety for complex agent state |
| **Package manager** | pnpm | Fast, strict, good monorepo support if we split later |
| **Test runner** | Vitest | Fast, TypeScript-native, good DX |
| **Database** | better-sqlite3 | Zero-config, embedded, fast for local cache |
| **LLM client** | @anthropic-ai/sdk | Direct SDK, no abstraction layer needed |
| **A11y tree first** | Yes | 20-50x cheaper than screenshots, works for 80%+ of WP elements |
| **YAML for flows** | Yes | Human-readable, version-controllable, diffable |
| **Zod for validation** | Yes | Runtime validation of YAML→types, good error messages |
| **Selector strategy** | Role-based > aria-label > test-id > CSS | Matches Playwright best practices, most resilient |
| **Cache scope** | Per (flow, step) | Same element differs across contexts |
| **Build tool** | tsup | Fast TypeScript bundling, ESM + CJS output |

---

## Success Criteria

### MVP Complete When:
1. All 5 core flows pass on Storefront theme
2. Second run achieves > 90% System 1 cache hit rate
3. Theme change (Storefront → Astra) is handled by System 1.5/2 without manual intervention
4. Console/DOM evaluators catch injected PHP warnings
5. Cost per full suite run < $0.05 (after cache is warm)
6. CLI produces clear, actionable output
7. JSON report suitable for CI/CD consumption

### Quality Metrics to Track:
- **Cache hit rate** — target: > 90% after first run
- **False positive rate** — target: < 5% of reported issues are not real bugs
- **Cost per run** — target: < $0.05 (warm cache), < $0.50 (cold cache)
- **Execution time** — target: < 60s for full 5-flow suite
- **Theme portability** — target: flows work on 3+ themes without manual edits

---

## Getting Started (Day 1 Checklist)

```bash
# 1. Create project
mkdir woo-qa-agent && cd woo-qa-agent
pnpm init
pnpm add typescript @anthropic-ai/sdk playwright better-sqlite3 commander yaml zod chalk
pnpm add -D vitest @types/better-sqlite3 @types/node @wordpress/env tsup

# 2. Configure TypeScript
npx tsc --init --target ES2022 --module NodeNext --outDir dist --rootDir src --strict

# 3. Set up wp-env
echo '{"core":"WordPress/WordPress#6.8","plugins":["https://downloads.wordpress.org/plugin/woocommerce.latest-stable.zip"],"config":{"WP_DEBUG":true}}' > .wp-env.json
npx wp-env start

# 4. Install Playwright browsers
npx playwright install chromium

# 5. Create .env
echo 'ANTHROPIC_API_KEY=sk-ant-...' > .env
echo 'WP_URL=http://localhost:8889' >> .env

# 6. Seed WooCommerce test data
npx wp-env run cli -- wp wc product create --name="Test Simple Product" --type=simple --regular_price=19.99 --user=1
npx wp-env run cli -- wp option update woocommerce_calc_taxes no
npx wp-env run cli -- wp option update woocommerce_enable_coupons no

# 7. Verify
curl -s http://localhost:8889/shop | grep "Test Simple Product"
```
