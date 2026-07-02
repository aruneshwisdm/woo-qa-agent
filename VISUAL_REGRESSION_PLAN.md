# Visual Regression Testing — Detailed Execution Plan

**Date:** 2026-07-02
**Phase:** 2A (Post-MVP)
**Reference:** [EXECUTION_PLAN.md](./EXECUTION_PLAN.md) Phase 2A
**Estimated Duration:** 10 days (2 sprints of 5 days)

---

## Overview

Add a visual regression evaluator that catches unintended UI changes across deployments, theme updates, and plugin installations. Uses a two-layer approach:

1. **Layer 1 — Pixel Diff (pixelmatch):** Fast, deterministic, zero-cost pixel comparison against stored baselines. Catches every visual change, intentional or not.
2. **Layer 2 — VLM Semantic Diff (Claude Sonnet):** When pixel diff detects a change, a VLM analyzes both screenshots to determine if it's a real bug or an acceptable change (content update, dynamic data, etc.).

This hybrid eliminates the #1 problem with visual regression testing: **false positives**. Pixel diff has perfect recall (catches everything), VLM provides precision (filters noise).

---

## Architecture

```
                    ┌─────────────────────────────┐
                    │   Evaluator Pipeline         │
                    │   (runs after each step)      │
                    ├─────────────────────────────┤
                    │  DomDiffEvaluator            │
                    │  ConsoleMonitorEvaluator     │
                    │  HttpMonitorEvaluator        │
                    │  VisualDiffEvaluator  ← NEW  │
                    └──────────┬──────────────────┘
                               │
                    ┌──────────▼──────────────────┐
                    │   VisualDiffEvaluator        │
                    │                              │
                    │  1. Capture current screenshot│
                    │  2. Load baseline (if exists) │
                    │  3. pixelmatch comparison     │
                    │  4. Apply mask regions        │
                    │  5. Diff pixel count          │
                    │     ├─ Below threshold → PASS │
                    │     └─ Above threshold ───────┤
                    │  6. VLM semantic comparison   │
                    │     ├─ "Acceptable change" ──→│ info
                    │     └─ "Visual regression" ──→│ warning/error
                    └─────────────────────────────┘
```

### Integration Points

| Component | How Visual Diff Plugs In |
|---|---|
| `evaluators/evaluator.ts` | New evaluator added to `createDefaultEvaluators()` (only when baseline mode is enabled) |
| `core/agent.ts` | No changes — evaluator pipeline already calls all evaluators per step |
| `core/types.ts` | Add `VisualDiffConfig` interface, extend `EvalResult` with `screenshotDiff` field |
| `memory/db.ts` | New `visual_baselines` table in SQLite |
| `cli.ts` | New `baseline` command group |
| `reporter/console-reporter.ts` | Show visual diff summary with pixel diff % |
| `reporter/json-reporter.ts` | Include diff images and VLM verdicts |

---

## Directory Structure (New Files)

```
src/
├── evaluators/
│   └── visual-diff.ts              # VisualDiffEvaluator implementation
│
├── visual/
│   ├── baseline-manager.ts         # Save, load, update, approve baselines
│   ├── comparator.ts               # pixelmatch wrapper with mask support
│   ├── masking.ts                  # WordPress-specific dynamic region masking
│   ├── vlm-comparator.ts           # VLM-based semantic diff (Layer 2)
│   └── config.ts                   # Visual diff configuration defaults
│
baselines/                           # Stored baseline screenshots (gitignored by default)
├── guest-checkout/
│   ├── nav-shop.png
│   ├── click-add-to-cart.png
│   └── ...
├── admin-product-crud/
│   └── ...
└── .visual-config.yaml             # Per-project visual diff settings

diff-output/                         # Generated diff images (gitignored)
├── guest-checkout/
│   ├── nav-shop-diff.png
│   └── nav-shop-current.png
└── ...
```

---

## Sprint 1: Pixel Diff Foundation (Days 1-5)

### Day 1: Visual Diff Configuration & Types

**Tasks:**
1. Define visual diff configuration types
2. Add visual config to `AgentConfig`
3. Create `.visual-config.yaml` schema

**New Types (`src/core/types.ts` additions):**
```typescript
export interface VisualDiffConfig {
  enabled: boolean;
  baselineDir: string;              // default: './baselines'
  diffOutputDir: string;            // default: './diff-output'
  threshold: number;                // pixelmatch threshold (0-1), default: 0.1
  diffPixelRatio: number;           // % of pixels that can differ, default: 0.01 (1%)
  includeAntialiasing: boolean;     // count anti-aliased pixels, default: false
  fullPage: boolean;                // full page vs viewport screenshots, default: false
  captureOn: 'every_step' | 'verify_steps' | 'screenshot_steps' | 'custom';
  vlmVerify: boolean;               // use VLM to verify pixel diffs, default: true
  vlmThreshold: number;             // min diff % before invoking VLM, default: 0.005 (0.5%)
  maskRules: MaskRule[];            // regions to ignore
  viewportSize: { width: number; height: number };
}

export interface MaskRule {
  name: string;                     // human-readable name: "WP Admin Bar"
  selector?: string;                // CSS selector to mask
  region?: { x: number; y: number; width: number; height: number };
  type: 'ignore' | 'blur';         // ignore = skip pixels, blur = reduce sensitivity
}

export interface VisualDiffResult {
  stepId: string;
  baselinePath: string;
  currentPath: string;
  diffPath: string;
  totalPixels: number;
  diffPixels: number;
  diffPercentage: number;
  threshold: number;
  passed: boolean;                  // under threshold
  maskedRegions: string[];          // which masks were applied
  vlmVerdict?: VlmVisualVerdict;
}

export interface VlmVisualVerdict {
  isRegression: boolean;
  confidence: number;
  category: 'layout_shift' | 'color_change' | 'missing_element' | 'new_element'
           | 'text_change' | 'dynamic_content' | 'font_rendering' | 'acceptable';
  description: string;
  affectedArea: string;             // e.g., "checkout form header"
  severity: 'critical' | 'major' | 'minor' | 'cosmetic';
}
```

**Visual Config File (`.visual-config.yaml`):**
```yaml
# Visual regression testing configuration
enabled: true
threshold: 0.1
diffPixelRatio: 0.01
includeAntialiasing: false
fullPage: false
captureOn: every_step
vlmVerify: true
vlmThreshold: 0.005

viewport:
  width: 1280
  height: 720

maskRules:
  # WordPress-specific masks
  - name: WP Admin Bar
    selector: "#wpadminbar"
    type: ignore

  - name: Nonce Fields
    selector: "input[name='_wpnonce'], input[name='woocommerce-process-checkout-nonce']"
    type: ignore

  - name: Cart Hash
    selector: "input[name='_wp_http_referer']"
    type: ignore

  - name: Dynamic Timestamps
    selector: ".woocommerce-order-received time, .order-date, .comment-date"
    type: ignore

  - name: CAPTCHA
    selector: ".g-recaptcha, .h-captcha, .cf-turnstile"
    type: ignore

  - name: Ad Slots
    selector: "[id^='google_ads'], .ad-container, .advertisement"
    type: ignore

  - name: Live Chat Widget
    selector: "#tidio-chat, .intercom-lightweight-app, .crisp-client"
    type: ignore

# Flow-specific overrides
flowOverrides:
  guest-checkout:
    captureOn: every_step
    additionalMasks:
      - name: Order Number
        selector: ".woocommerce-order-overview__order strong"
        type: ignore
      - name: Order Date
        selector: ".woocommerce-order-overview__date strong"
        type: ignore

  admin-product-crud:
    captureOn: verify_steps
    additionalMasks:
      - name: Admin Notices
        selector: ".notice, .updated"
        type: blur
```

**Deliverables:**
- [ ] `VisualDiffConfig` types added to `types.ts`
- [ ] `.visual-config.yaml` parser with Zod validation
- [ ] Config merging: global defaults → `.visual-config.yaml` → CLI flags → flow overrides
- [ ] `src/visual/config.ts` exports `loadVisualConfig()` and `DEFAULT_VISUAL_CONFIG`

---

### Day 2-3: pixelmatch Comparator

**Tasks:**
1. Build pixelmatch wrapper with mask support
2. Implement baseline screenshot capture
3. Implement comparison pipeline: load baseline → capture current → apply masks → diff

**Comparator (`src/visual/comparator.ts`):**
```typescript
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import type { VisualDiffConfig, VisualDiffResult, MaskRule } from '../core/types.js';
import type { Page } from 'playwright';

export interface CompareOptions {
  baselinePath: string;
  currentPath: string;
  diffOutputPath: string;
  threshold: number;
  diffPixelRatio: number;
  includeAntialiasing: boolean;
  masks: ResolvedMask[];
}

export interface ResolvedMask {
  name: string;
  region: { x: number; y: number; width: number; height: number };
}

export async function captureForComparison(
  page: Page,
  config: VisualDiffConfig,
  flowName: string,
  stepId: string,
): Promise<string> {
  const dir = join(config.diffOutputDir, flowName);
  await mkdir(dir, { recursive: true });
  const filepath = join(dir, `${stepId}-current.png`);

  await page.screenshot({
    path: filepath,
    fullPage: config.fullPage,
  });

  return filepath;
}

export async function compareScreenshots(
  options: CompareOptions,
): Promise<{
  diffPixels: number;
  totalPixels: number;
  diffPercentage: number;
  diffImagePath: string;
}> {
  const baselineData = PNG.sync.read(await readFile(options.baselinePath));
  const currentData = PNG.sync.read(await readFile(options.currentPath));

  // Handle size mismatch: resize current to baseline dimensions
  if (baselineData.width !== currentData.width || baselineData.height !== currentData.height) {
    // Size mismatch is itself a regression signal
    return {
      diffPixels: baselineData.width * baselineData.height,
      totalPixels: baselineData.width * baselineData.height,
      diffPercentage: 1.0,
      diffImagePath: options.currentPath,
    };
  }

  const { width, height } = baselineData;
  const totalPixels = width * height;
  const diff = new PNG({ width, height });

  // Apply masks: zero out masked regions in both images before comparison
  const maskedBaseline = Buffer.from(baselineData.data);
  const maskedCurrent = Buffer.from(currentData.data);

  for (const mask of options.masks) {
    applyMask(maskedBaseline, width, mask.region);
    applyMask(maskedCurrent, width, mask.region);
  }

  const diffPixels = pixelmatch(
    maskedBaseline,
    maskedCurrent,
    diff.data,
    width,
    height,
    {
      threshold: options.threshold,
      includeAA: options.includeAntialiasing,
      diffColor: [255, 0, 0],       // red for diff pixels
      diffColorAlt: [0, 255, 0],    // green for anti-aliased
    },
  );

  await mkdir(dirname(options.diffOutputPath), { recursive: true });
  await writeFile(options.diffOutputPath, PNG.sync.write(diff));

  return {
    diffPixels,
    totalPixels,
    diffPercentage: diffPixels / totalPixels,
    diffImagePath: options.diffOutputPath,
  };
}

function applyMask(
  imageData: Buffer,
  imageWidth: number,
  region: { x: number; y: number; width: number; height: number },
): void {
  for (let y = region.y; y < region.y + region.height; y++) {
    for (let x = region.x; x < region.x + region.width; x++) {
      const idx = (y * imageWidth + x) * 4;
      // Set to transparent magenta (ignored by pixelmatch)
      imageData[idx] = 0;
      imageData[idx + 1] = 0;
      imageData[idx + 2] = 0;
      imageData[idx + 3] = 0;
    }
  }
}
```

**Key Implementation Details:**

| Concern | Approach |
|---|---|
| **Size mismatch** | Treat as 100% diff — viewport change is itself a regression signal |
| **Mask resolution** | CSS selectors → bounding boxes via `element.boundingBox()` at capture time |
| **Mask serialization** | Resolved mask regions stored alongside baseline for reproducibility |
| **Anti-aliasing** | Off by default (`includeAntialiasing: false`) — font smoothing differs across OS/GPU |
| **Diff image output** | Red pixels = changed, green = anti-aliased, transparent = masked |
| **Performance** | pixelmatch runs in ~50ms for 1280x720 — negligible vs network time |

**Deliverables:**
- [ ] `captureForComparison()` takes viewport screenshot
- [ ] `compareScreenshots()` returns diff count, percentage, diff image path
- [ ] Mask application zeroes out dynamic regions before comparison
- [ ] Size mismatch handled gracefully (not a crash)
- [ ] Unit tests: identical images → 0 diff, different images → correct diff count, masks work

---

### Day 3-4: Baseline Manager

**Tasks:**
1. Implement baseline save/load/update/approve lifecycle
2. Add SQLite schema for baseline metadata tracking
3. Build baseline directory structure management

**Baseline Lifecycle:**
```
  ┌────────────────┐
  │  No Baseline   │──── capture ────→ ┌─────────────┐
  │  (first run)   │                   │  PENDING     │
  └────────────────┘                   │  (needs      │
                                       │   approval)  │
                                       └──────┬──────┘
                                              │
                                     approve  │  reject
                                      ┌───────┴───────┐
                                      ▼               ▼
                               ┌─────────────┐  ┌──────────┐
                               │  APPROVED    │  │ DELETED   │
                               │  (active     │  └──────────┘
                               │   baseline)  │
                               └──────┬──────┘
                                      │
                            diff detected & accepted
                                      │
                                      ▼
                               ┌─────────────┐
                               │  UPDATED     │
                               │  (new version│
                               │   replaces   │
                               │   old)       │
                               └─────────────┘
```

**SQLite Schema Addition (`src/memory/db.ts`):**
```sql
CREATE TABLE IF NOT EXISTS visual_baselines (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  flow_name       TEXT NOT NULL,
  step_id         TEXT NOT NULL,
  baseline_path   TEXT NOT NULL,         -- relative path to baseline PNG
  mask_regions    TEXT,                  -- JSON array of resolved mask regions
  viewport_width  INTEGER NOT NULL,
  viewport_height INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  approved_by     TEXT,                  -- 'auto' or 'manual'
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  version         INTEGER DEFAULT 1,
  previous_id     INTEGER REFERENCES visual_baselines(id),
  UNIQUE(flow_name, step_id, status)
);

CREATE TABLE IF NOT EXISTS visual_diff_history (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id          INTEGER REFERENCES run_history(id),
  flow_name       TEXT NOT NULL,
  step_id         TEXT NOT NULL,
  baseline_id     INTEGER REFERENCES visual_baselines(id),
  diff_percentage REAL NOT NULL,
  diff_pixels     INTEGER NOT NULL,
  total_pixels    INTEGER NOT NULL,
  passed          INTEGER NOT NULL,      -- 0 or 1
  vlm_verdict     TEXT,                  -- JSON VlmVisualVerdict
  diff_image_path TEXT,
  current_path    TEXT,
  created_at      TEXT NOT NULL
);
```

**Baseline Manager (`src/visual/baseline-manager.ts`):**
```typescript
export class BaselineManager {
  constructor(
    private baselineDir: string,
    private db: Database,
  ) {}

  // Check if an approved baseline exists for this step
  hasBaseline(flowName: string, stepId: string): boolean;

  // Get the approved baseline path
  getBaselinePath(flowName: string, stepId: string): string | null;

  // Get stored mask regions for a baseline
  getMaskRegions(flowName: string, stepId: string): ResolvedMask[];

  // Save a new baseline (status = 'pending' unless autoApprove = true)
  saveBaseline(
    flowName: string,
    stepId: string,
    screenshotPath: string,
    masks: ResolvedMask[],
    viewport: { width: number; height: number },
    autoApprove?: boolean,
  ): void;

  // Approve a pending baseline
  approve(flowName: string, stepId: string): void;

  // Approve all pending baselines
  approveAll(): number;

  // Reject and delete a pending baseline
  reject(flowName: string, stepId: string): void;

  // Update an existing baseline with a new version
  update(
    flowName: string,
    stepId: string,
    newScreenshotPath: string,
    masks: ResolvedMask[],
  ): void;

  // List all baselines with their status
  list(flowName?: string): BaselineInfo[];

  // Record a diff result
  recordDiff(result: VisualDiffResult, runId: number): void;

  // Get diff history for a step
  getDiffHistory(flowName: string, stepId: string, limit?: number): VisualDiffResult[];

  // Delete baselines for a flow (or all)
  deleteBaselines(flowName?: string): number;
}
```

**Auto-Approve Mode:**
- First run with `--visual-update` flag: capture screenshots and auto-approve as baselines
- Subsequent runs: compare against approved baselines
- When a diff is detected and accepted: `--visual-update` replaces the old baseline

**Deliverables:**
- [ ] `BaselineManager` class with full CRUD operations
- [ ] SQLite tables `visual_baselines` and `visual_diff_history` created
- [ ] Baselines stored at `baselines/{flowName}/{stepId}.png`
- [ ] Baseline version history maintained (can rollback)
- [ ] `list()` shows all baselines with status, version, last comparison
- [ ] Unit tests: save/load/approve/update lifecycle

---

### Day 4-5: WordPress Masking Engine

**Tasks:**
1. Build CSS selector → bounding box resolver
2. Implement WordPress-specific default masks
3. Support custom mask rules from `.visual-config.yaml`

**Masking Engine (`src/visual/masking.ts`):**
```typescript
import type { Page } from 'playwright';
import type { MaskRule, VisualDiffConfig } from '../core/types.js';

export interface ResolvedMask {
  name: string;
  region: { x: number; y: number; width: number; height: number };
}

// Default WordPress masks — always applied unless explicitly disabled
export const WP_DEFAULT_MASKS: MaskRule[] = [
  { name: 'WP Admin Bar', selector: '#wpadminbar', type: 'ignore' },
  { name: 'Nonce Fields', selector: 'input[type="hidden"][name*="nonce"]', type: 'ignore' },
  { name: 'CAPTCHA', selector: '.g-recaptcha, .h-captcha, .cf-turnstile', type: 'ignore' },
  { name: 'Live Chat', selector: '#tidio-chat, .intercom-lightweight-app', type: 'ignore' },
  { name: 'Cookie Consent', selector: '.cookie-notice, #cookie-law-info-bar', type: 'ignore' },
];

// WooCommerce-specific masks
export const WOO_DEFAULT_MASKS: MaskRule[] = [
  { name: 'Order Number', selector: '.woocommerce-order-overview__order strong', type: 'ignore' },
  { name: 'Order Date', selector: '.woocommerce-order-overview__date', type: 'ignore' },
  { name: 'Payment Transaction ID', selector: '.woocommerce-order-overview__payment-method', type: 'ignore' },
  { name: 'Cart Hash Input', selector: 'input[name="cart"]', type: 'ignore' },
  { name: 'Checkout Nonce', selector: '#woocommerce-process-checkout-nonce', type: 'ignore' },
  { name: 'Update Cart Nonce', selector: '#_wpnonce', type: 'ignore' },
];

export async function resolveMasks(
  page: Page,
  rules: MaskRule[],
): Promise<ResolvedMask[]> {
  const resolved: ResolvedMask[] = [];

  for (const rule of rules) {
    if (rule.region) {
      // Static region mask — use directly
      resolved.push({ name: rule.name, region: rule.region });
      continue;
    }

    if (rule.selector) {
      // CSS selector mask — resolve to bounding boxes
      const elements = await page.locator(rule.selector).all();
      for (const element of elements) {
        const box = await element.boundingBox();
        if (box) {
          resolved.push({
            name: rule.name,
            region: {
              x: Math.floor(box.x),
              y: Math.floor(box.y),
              width: Math.ceil(box.width),
              height: Math.ceil(box.height),
            },
          });
        }
      }
    }
  }

  return resolved;
}

export function getMasksForStep(
  config: VisualDiffConfig,
  flowName: string,
): MaskRule[] {
  const masks = [
    ...WP_DEFAULT_MASKS,
    ...WOO_DEFAULT_MASKS,
    ...config.maskRules,
  ];

  // Add flow-specific overrides from config
  // (loaded from .visual-config.yaml flowOverrides section)

  return masks;
}
```

**WordPress-Specific Masking Concerns:**

| Dynamic Element | Why It Changes | Mask Strategy |
|---|---|---|
| Admin bar | Only visible to logged-in users | Ignore `#wpadminbar` |
| Nonce fields | Security tokens regenerate every page load | Ignore all `input[name*="nonce"]` |
| Order numbers | Auto-increment per order | Ignore `.woocommerce-order-overview__order` |
| Timestamps | Current date/time | Ignore `.order-date`, `time` elements |
| CAPTCHA | External widget, renders differently | Ignore `.g-recaptcha` etc. |
| Cookie banners | User interaction state varies | Ignore `.cookie-notice` |
| Live chat | External widget, dynamic position | Ignore chat widget selectors |
| Cart count badge | Changes with cart state | Ignore `.cart-contents-count` |
| Sale badges | May show countdown timers | Blur `.onsale` |
| Recently viewed | Session-dependent content | Ignore `.woocommerce-widget-layered-nav` |

**Deliverables:**
- [ ] `resolveMasks()` converts CSS selectors to pixel regions using Playwright bounding boxes
- [ ] WordPress + WooCommerce default masks applied automatically
- [ ] Custom masks from `.visual-config.yaml` merged with defaults
- [ ] Flow-specific mask overrides work
- [ ] Unit tests: mask resolution returns correct bounding boxes

---

## Sprint 2: VLM Layer + CLI + Integration (Days 6-10)

### Day 6-7: VLM Semantic Comparator

**Tasks:**
1. Build VLM visual comparison prompt
2. Implement two-image comparison (baseline vs current)
3. Parse VLM response to `VlmVisualVerdict`
4. Integrate with the evaluator decision flow

**When VLM is Invoked:**
- Only when pixel diff exceeds `vlmThreshold` (default 0.5%)
- VLM receives both screenshots side-by-side
- VLM decides: is this a real regression or acceptable change?

**VLM Prompt (`src/visual/vlm-comparator.ts`):**
```typescript
export function buildVisualComparisonPrompt(
  flowName: string,
  stepId: string,
  stepDescription: string,
  diffPercentage: number,
  maskedRegions: string[],
): string {
  return `You are a visual regression testing expert analyzing two screenshots of a WordPress/WooCommerce page.

CONTEXT:
- Test flow: "${flowName}"
- Step: "${stepId}" — ${stepDescription}
- Pixel diff: ${(diffPercentage * 100).toFixed(2)}% of pixels changed
- Already masked (excluded from diff): ${maskedRegions.join(', ') || 'none'}

IMAGE 1: The approved BASELINE screenshot (expected appearance)
IMAGE 2: The CURRENT screenshot (what the page looks like now)

Analyze the visual differences between these two screenshots.

CLASSIFICATION RULES:
- "dynamic_content": Text that naturally changes (dates, counts, prices from live data)
- "font_rendering": Sub-pixel font differences from OS/browser rendering
- "layout_shift": Elements moved position or changed size
- "color_change": Background, text, or border colors changed
- "missing_element": An element present in baseline is gone
- "new_element": A new element appeared that wasn't in baseline
- "text_change": Static text content changed
- "acceptable": Change is cosmetic and non-functional

SEVERITY RULES:
- "critical": Checkout/payment broken, key CTA missing, page layout destroyed
- "major": Significant layout shift, wrong colors on primary elements, missing product info
- "minor": Small spacing changes, secondary element styling differences
- "cosmetic": Sub-pixel shifts, font weight slight differences, box-shadow changes

Return ONLY a JSON object:
{
  "isRegression": true/false,
  "confidence": 0.0-1.0,
  "category": "layout_shift|color_change|missing_element|new_element|text_change|dynamic_content|font_rendering|acceptable",
  "description": "One sentence describing what changed",
  "affectedArea": "Which part of the page is affected",
  "severity": "critical|major|minor|cosmetic"
}`;
}
```

**Two-Image VLM Call:**
```typescript
export async function vlmCompareScreenshots(
  client: AIClient,
  baselinePath: string,
  currentPath: string,
  prompt: string,
): Promise<VlmVisualVerdict> {
  const baselineB64 = (await readFile(baselinePath)).toString('base64');
  const currentB64 = (await readFile(currentPath)).toString('base64');

  // Send both images to Sonnet in a single request
  const response = await client.chatWithImages(
    'sonnet',
    prompt,
    [
      { base64: baselineB64, mediaType: 'image/png', label: 'BASELINE' },
      { base64: currentB64, mediaType: 'image/png', label: 'CURRENT' },
    ],
  );

  return JSON.parse(response) as VlmVisualVerdict;
}
```

**Cost Analysis:**
| Scenario | Cost |
|---|---|
| Pixel diff below threshold (no VLM) | $0.00 |
| Pixel diff above threshold → VLM call | ~$0.015 (2 images + prompt to Sonnet) |
| Full suite (18 steps), 3 diffs trigger VLM | ~$0.045 |
| Full suite, warm baselines, no changes | $0.00 |

**Decision Matrix:**

| Pixel Diff | VLM Says | Action |
|---|---|---|
| < 0.5% | (not called) | PASS — within tolerance |
| 0.5% - 5% | "acceptable" / "dynamic_content" | PASS as info |
| 0.5% - 5% | "layout_shift" / "color_change" | WARNING |
| > 5% | "missing_element" / "layout_shift" | ERROR |
| > 5% | "critical" severity | CRITICAL — fail the step |
| 100% (size mismatch) | (not called) | ERROR — viewport changed |

**Deliverables:**
- [ ] `vlmCompareScreenshots()` sends two images to Sonnet, returns `VlmVisualVerdict`
- [ ] `AIClient` extended with `chatWithImages()` for multi-image requests
- [ ] Decision matrix implemented in evaluator
- [ ] VLM only invoked when pixel diff exceeds threshold (cost guard)
- [ ] Unit tests: mock VLM responses, verify decision logic

---

### Day 7-8: VisualDiffEvaluator

**Tasks:**
1. Implement the `Evaluator` interface for visual diffs
2. Wire up the full pipeline: capture → compare → mask → VLM (if needed)
3. Integrate into `createDefaultEvaluators()` when visual mode is enabled

**Evaluator (`src/evaluators/visual-diff.ts`):**
```typescript
import type { Evaluator, StepContext, FlowContext } from './evaluator.js';
import type { EvalResult, VisualDiffConfig } from '../core/types.js';
import { BaselineManager } from '../visual/baseline-manager.js';
import { captureForComparison, compareScreenshots } from '../visual/comparator.js';
import { resolveMasks, getMasksForStep } from '../visual/masking.js';
import { vlmCompareScreenshots, buildVisualComparisonPrompt } from '../visual/vlm-comparator.js';
import type { AIClient } from '../ai/client.js';

export class VisualDiffEvaluator implements Evaluator {
  name = 'Visual Diff';

  constructor(
    private config: VisualDiffConfig,
    private baselineManager: BaselineManager,
    private aiClient?: AIClient,     // optional — only needed for VLM layer
  ) {}

  async runAfterStep(context: StepContext): Promise<EvalResult[]> {
    // Check if we should capture on this step
    if (!this.shouldCapture(context)) return [];

    const { page, step, flow } = context;
    const results: EvalResult[] = [];

    // 1. Capture current screenshot
    const currentPath = await captureForComparison(
      page, this.config, flow.name, step.id,
    );

    // 2. Check for existing baseline
    if (!this.baselineManager.hasBaseline(flow.name, step.id)) {
      // No baseline yet — save current as pending baseline
      const masks = await resolveMasks(page, getMasksForStep(this.config, flow.name));
      this.baselineManager.saveBaseline(
        flow.name, step.id, currentPath, masks, this.config.viewportSize,
      );
      results.push({
        evaluator: this.name,
        passed: true,
        details: `New baseline captured for ${flow.name}/${step.id} (pending approval)`,
        severity: 'info',
      });
      return results;
    }

    // 3. Load baseline and masks
    const baselinePath = this.baselineManager.getBaselinePath(flow.name, step.id)!;
    const masks = this.baselineManager.getMaskRegions(flow.name, step.id);

    // 4. Pixel comparison with masks
    const diffResult = await compareScreenshots({
      baselinePath,
      currentPath,
      diffOutputPath: currentPath.replace('-current.png', '-diff.png'),
      threshold: this.config.threshold,
      diffPixelRatio: this.config.diffPixelRatio,
      includeAntialiasing: this.config.includeAntialiasing,
      masks,
    });

    // 5. Evaluate result
    if (diffResult.diffPercentage <= this.config.diffPixelRatio) {
      // Under threshold — pass
      results.push({
        evaluator: this.name,
        passed: true,
        details: `Visual diff: ${(diffResult.diffPercentage * 100).toFixed(3)}% (threshold: ${(this.config.diffPixelRatio * 100).toFixed(1)}%)`,
        severity: 'info',
      });
      return results;
    }

    // 6. Above threshold — invoke VLM if enabled and available
    if (this.config.vlmVerify && this.aiClient && diffResult.diffPercentage >= this.config.vlmThreshold) {
      const prompt = buildVisualComparisonPrompt(
        flow.name,
        step.id,
        step.target,
        diffResult.diffPercentage,
        masks.map(m => m.name),
      );

      const verdict = await vlmCompareScreenshots(
        this.aiClient,
        baselinePath,
        currentPath,
        prompt,
      );

      if (!verdict.isRegression) {
        results.push({
          evaluator: this.name,
          passed: true,
          details: `Visual diff: ${(diffResult.diffPercentage * 100).toFixed(2)}% — VLM: "${verdict.category}" (${verdict.description})`,
          severity: 'info',
        });
      } else {
        results.push({
          evaluator: this.name,
          passed: false,
          details: `Visual regression: ${verdict.description} [${verdict.category}] — ${(diffResult.diffPercentage * 100).toFixed(2)}% pixels changed. Diff: ${diffResult.diffImagePath}`,
          severity: verdict.severity === 'critical' ? 'critical'
                  : verdict.severity === 'major' ? 'error'
                  : 'warning',
        });
      }

      return results;
    }

    // 7. No VLM — report pixel diff as warning
    results.push({
      evaluator: this.name,
      passed: false,
      details: `Visual diff: ${(diffResult.diffPercentage * 100).toFixed(2)}% pixels changed (threshold: ${(this.config.diffPixelRatio * 100).toFixed(1)}%). Diff image: ${diffResult.diffImagePath}`,
      severity: diffResult.diffPercentage > 0.05 ? 'error' : 'warning',
    });

    return results;
  }

  async runAfterFlow(context: FlowContext): Promise<EvalResult[]> {
    // Summary: count total visual diffs detected across all steps
    return [];
  }

  private shouldCapture(context: StepContext): boolean {
    switch (this.config.captureOn) {
      case 'every_step':
        return true;
      case 'verify_steps':
        return context.step.action.startsWith('verify_');
      case 'screenshot_steps':
        return context.step.action === 'screenshot';
      default:
        return true;
    }
  }
}
```

**Integration into Evaluator Pipeline (`src/evaluators/evaluator.ts` changes):**
```typescript
export function createDefaultEvaluators(
  visualConfig?: VisualDiffConfig,
  baselineManager?: BaselineManager,
  aiClient?: AIClient,
): Evaluator[] {
  const evaluators: Evaluator[] = [
    new DomDiffEvaluator(),
    new ConsoleMonitorEvaluator(),
    new HttpMonitorEvaluator(),
  ];

  if (visualConfig?.enabled && baselineManager) {
    evaluators.push(
      new VisualDiffEvaluator(visualConfig, baselineManager, aiClient),
    );
  }

  return evaluators;
}
```

**Deliverables:**
- [ ] `VisualDiffEvaluator` implements `Evaluator` interface
- [ ] Capture-on-demand logic respects `captureOn` config
- [ ] Missing baseline → auto-capture as pending
- [ ] Existing baseline → pixel diff → VLM (if needed) → EvalResult
- [ ] Integration test: create baseline, modify page, detect diff

---

### Day 8-9: CLI Baseline Commands

**Tasks:**
1. Add `baseline` command group to CLI
2. Implement baseline capture, approve, update, list, diff operations
3. Add `--visual` and `--visual-update` flags to `run` command

**CLI Commands (`src/cli.ts` additions):**
```bash
# Capture baselines for all flows (auto-approve on first capture)
pnpm qa baseline capture --all
pnpm qa baseline capture flows/guest-checkout.yaml

# Capture with specific viewport
pnpm qa baseline capture --all --viewport 1920x1080

# List all baselines and their status
pnpm qa baseline list
pnpm qa baseline list --flow guest-checkout
# Output:
#   guest-checkout/nav-shop           approved  v2  2026-07-02  1280x720
#   guest-checkout/click-add-to-cart  approved  v1  2026-07-01  1280x720
#   guest-checkout/verify-cart-notice pending   v1  2026-07-02  1280x720

# Approve pending baselines
pnpm qa baseline approve --all
pnpm qa baseline approve --flow guest-checkout
pnpm qa baseline approve --flow guest-checkout --step nav-shop

# Reject pending baselines
pnpm qa baseline reject --flow guest-checkout --step nav-shop

# Update baselines from current screenshots
pnpm qa baseline update --all
pnpm qa baseline update --flow guest-checkout

# Show diff between baseline and current for a specific step
pnpm qa baseline diff --flow guest-checkout --step nav-shop
# Opens diff image or prints diff percentage

# Delete baselines
pnpm qa baseline delete --all
pnpm qa baseline delete --flow guest-checkout

# Show diff history
pnpm qa baseline history --flow guest-checkout --step nav-shop --limit 10

# Run with visual regression enabled
pnpm qa run flows/guest-checkout.yaml --visual

# Run and update baselines for changed steps
pnpm qa run flows/guest-checkout.yaml --visual-update

# Run visual-only (skip other evaluators, just compare screenshots)
pnpm qa run flows/guest-checkout.yaml --visual-only

# Configure visual diff threshold from CLI
pnpm qa run flows/guest-checkout.yaml --visual --diff-threshold 0.02
```

**Console Reporter Visual Output:**
```
  ✓ nav-shop              navigate /shop           [cache]    142ms
    📸 Visual: 0.001% diff (pass)
  ✓ click-add-to-cart      click "Add to Cart"     [cache]    891ms
    📸 Visual: 0.000% diff (pass)
  ✓ verify-cart-notice     verify "added to cart"  [cache]    203ms
    📸 Visual: NEW BASELINE (pending approval)
  ✓ nav-cart               navigate /cart           [cache]    178ms
    📸 Visual: 2.34% diff → VLM: "dynamic_content" (cart count badge updated) — pass
  ⚠ click-checkout         click "Checkout"        [cache]    1204ms
    📸 Visual: 8.71% diff → VLM: "layout_shift" — REGRESSION
        Affected: Checkout button moved 40px down due to new upsell banner
        Diff image: diff-output/guest-checkout/click-checkout-diff.png

  ──────────────────────────────────────
  Visual Summary:
    Compared:    12 steps
    Passed:      10
    New:         1 (pending approval)
    Regressions: 1 (1 major)
  ──────────────────────────────────────
```

**Deliverables:**
- [ ] `pnpm qa baseline capture --all` captures screenshots for every step
- [ ] `pnpm qa baseline list` shows all baselines with status
- [ ] `pnpm qa baseline approve --all` approves pending baselines
- [ ] `pnpm qa run --visual` runs with visual diff evaluator active
- [ ] `pnpm qa run --visual-update` updates baselines for accepted changes
- [ ] Console reporter shows visual diff results inline with step output

---

### Day 9-10: Multi-Viewport & Reporter Integration

**Tasks:**
1. Support multiple viewport sizes (desktop, tablet, mobile)
2. Build diff image gallery in JSON reporter
3. Add visual regression section to console reporter
4. Write integration tests

**Multi-Viewport Support:**
```yaml
# .visual-config.yaml
viewports:
  - name: desktop
    width: 1280
    height: 720
    enabled: true

  - name: tablet
    width: 768
    height: 1024
    enabled: true

  - name: mobile
    width: 375
    height: 812
    enabled: false    # disabled by default, enable per-flow
```

```bash
# Run visual regression across viewports
pnpm qa run flows/guest-checkout.yaml --visual --viewports desktop,tablet,mobile

# Baselines stored per viewport
baselines/
├── guest-checkout/
│   ├── desktop/
│   │   ├── nav-shop.png
│   │   └── ...
│   ├── tablet/
│   │   ├── nav-shop.png
│   │   └── ...
│   └── mobile/
│       ├── nav-shop.png
│       └── ...
```

**JSON Reporter Addition:**
```json
{
  "flowName": "guest-checkout",
  "visualRegression": {
    "enabled": true,
    "viewport": "1280x720",
    "totalSteps": 18,
    "comparedSteps": 12,
    "newBaselines": 1,
    "passed": 10,
    "regressions": 1,
    "diffs": [
      {
        "stepId": "click-checkout",
        "diffPercentage": 0.0871,
        "baselinePath": "baselines/guest-checkout/click-checkout.png",
        "currentPath": "diff-output/guest-checkout/click-checkout-current.png",
        "diffPath": "diff-output/guest-checkout/click-checkout-diff.png",
        "vlmVerdict": {
          "isRegression": true,
          "confidence": 0.92,
          "category": "layout_shift",
          "description": "Checkout button moved 40px down due to new upsell banner",
          "affectedArea": "Checkout form CTA area",
          "severity": "major"
        }
      }
    ]
  }
}
```

**Integration Tests:**
```typescript
describe('VisualDiffEvaluator', () => {
  it('passes when screenshots match baseline', async () => {
    // Arrange: save a baseline, capture identical screenshot
    // Act: run evaluator
    // Assert: result.passed === true, diffPercentage < threshold
  });

  it('detects pixel differences above threshold', async () => {
    // Arrange: save baseline, capture modified screenshot
    // Act: run evaluator
    // Assert: result.passed === false, diff image generated
  });

  it('masks WordPress admin bar', async () => {
    // Arrange: baseline without admin bar, current with admin bar
    // Act: run evaluator with WP_DEFAULT_MASKS
    // Assert: diff ignores admin bar region, result.passed === true
  });

  it('captures new baseline when none exists', async () => {
    // Arrange: no baseline in DB
    // Act: run evaluator
    // Assert: new baseline saved with status 'pending'
  });

  it('invokes VLM only when diff exceeds vlmThreshold', async () => {
    // Arrange: mock AIClient, set vlmThreshold to 0.005
    // Act: run with 0.003 diff → verify VLM NOT called
    //      run with 0.01 diff → verify VLM called
  });

  it('handles viewport size mismatch gracefully', async () => {
    // Arrange: baseline at 1280x720, capture at 1920x1080
    // Act: run evaluator
    // Assert: reports as error (100% diff), does not crash
  });
});
```

**Deliverables:**
- [ ] Multi-viewport baseline capture and comparison
- [ ] JSON reporter includes visual regression section with diff paths
- [ ] Console reporter shows inline visual diff results per step
- [ ] Integration tests covering: match, mismatch, mask, new baseline, VLM invoke
- [ ] All existing tests still pass (no regressions in evaluator pipeline)

---

## Flow YAML Extensions

Visual regression behavior can be configured per-flow in the YAML:

```yaml
name: guest-checkout
description: Complete checkout as a guest user

visual:
  enabled: true
  captureOn: every_step
  diffPixelRatio: 0.015           # slightly higher threshold for checkout
  masks:
    - name: Order Number
      selector: ".woocommerce-order-overview__order strong"
      type: ignore
    - name: Payment Gateway Frame
      selector: "iframe[name*='stripe'], iframe[name*='paypal']"
      type: ignore

steps:
  - id: nav-shop
    action: navigate
    target: /shop
    visual:                        # per-step visual config
      fullPage: true               # capture full page for this step
      threshold: 0.2               # more tolerant for this step

  - id: verify-order-received
    action: verify_text
    target: order confirmation page
    expect: "Order received"
    visual:
      skip: true                   # skip visual comparison (too dynamic)
```

---

## Dependencies

All dependencies are **already installed** in the project:

| Package | Version | Purpose |
|---|---|---|
| `pixelmatch` | ^6.0.0 | Pixel-level image comparison |
| `pngjs` | ^7.0.0 | PNG encoding/decoding for pixelmatch |
| `@anthropic-ai/sdk` | ^0.109.0 | VLM calls for semantic comparison |
| `better-sqlite3` | ^11.0.0 | Baseline metadata storage |
| `playwright` | ^1.50.0 | Screenshot capture |

No new dependencies required.

---

## Performance Budget

| Operation | Expected Time | Token Cost |
|---|---|---|
| Screenshot capture (viewport) | ~100ms | $0.00 |
| Screenshot capture (full page) | ~300ms | $0.00 |
| pixelmatch comparison | ~50ms | $0.00 |
| Mask resolution (5 selectors) | ~150ms | $0.00 |
| VLM comparison (when triggered) | ~2-3s | ~$0.015 |
| Full 18-step flow (no VLM) | +~5s overhead | $0.00 |
| Full 18-step flow (3 VLM calls) | +~12s overhead | ~$0.045 |

**Visual diff adds ~5 seconds to a full flow run with warm baselines and no changes.**
VLM calls are the only variable — budgeted at $0.015/call.

---

## Risk & Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Font rendering differs across OS | False positives from sub-pixel text differences | Anti-aliasing exclusion (`includeAntialiasing: false`), VLM filters as "font_rendering" |
| Baseline drift | Old baselines cause false alarms after intentional redesigns | `--visual-update` flag, bulk approve commands |
| VLM hallucination | VLM says "acceptable" when it's actually a regression | Conservative VLM threshold — pixel diff > 5% always flags regardless of VLM |
| Screenshot timing | Animations in progress when screenshot captured | `page.waitForLoadState('networkidle')` before capture |
| Storage growth | Baseline images consume disk | One PNG per (flow, step, viewport) — ~50KB each, ~5MB for full suite |
| CI flakiness | Rendering differences between local and CI environments | Separate baseline sets per environment (local vs CI), or Docker-based rendering |

---

## Success Criteria

### Phase 2A Complete When:
1. `pnpm qa baseline capture --all` captures baselines for all 5 flows
2. `pnpm qa run --all --visual` compares against baselines and reports diffs
3. WordPress admin bar, nonces, and dynamic timestamps are correctly masked
4. VLM correctly classifies "dynamic_content" vs "layout_shift" in 90%+ of cases
5. Zero false positives on a clean WooCommerce install with warm baselines
6. `--visual-update` flow: detect change → accept → update baseline works end-to-end
7. JSON report includes diff images and VLM verdicts
8. All existing 14 unit tests still pass
9. 10+ new tests covering visual diff pipeline

---

## Implementation Order Summary

| Day | Focus | Key Deliverable |
|---|---|---|
| 1 | Types + Config | `VisualDiffConfig`, `.visual-config.yaml` parser |
| 2-3 | pixelmatch Comparator | `compareScreenshots()` with mask support |
| 3-4 | Baseline Manager | Save/load/approve/update lifecycle, SQLite schema |
| 4-5 | WordPress Masking | Default masks, CSS selector → region resolver |
| 6-7 | VLM Comparator | Two-image Sonnet prompt, `VlmVisualVerdict` |
| 7-8 | VisualDiffEvaluator | Full evaluator pipeline integration |
| 8-9 | CLI Commands | `baseline` command group, `--visual` flags |
| 9-10 | Multi-Viewport + Tests | Multiple viewports, reporter integration, tests |
