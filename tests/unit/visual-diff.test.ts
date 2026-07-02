import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { compareScreenshots } from '../../src/visual/comparator.js';
import { WP_DEFAULT_MASKS, WOO_DEFAULT_MASKS, getMasksForStep } from '../../src/visual/masking.js';
import { loadVisualConfig, DEFAULT_VISUAL_CONFIG } from '../../src/visual/config.js';
import type { ResolvedMask, VisualDiffConfig } from '../../src/core/types.js';

const TEST_DIR = './test-visual-tmp';
const TEST_DB = join(TEST_DIR, 'test.db');

let canUseSqlite = false;
try {
  const { default: Database } = await import('better-sqlite3');
  const testDb = new Database(':memory:');
  testDb.close();
  canUseSqlite = true;
} catch {
  canUseSqlite = false;
}

function createTestPng(
  width: number,
  height: number,
  color: [number, number, number, number] = [255, 0, 0, 255],
): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      png.data[idx] = color[0];
      png.data[idx + 1] = color[1];
      png.data[idx + 2] = color[2];
      png.data[idx + 3] = color[3];
    }
  }
  return PNG.sync.write(png);
}

function createTestPngWithRegion(
  width: number,
  height: number,
  bgColor: [number, number, number, number],
  region: { x: number; y: number; w: number; h: number },
  regionColor: [number, number, number, number],
): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const inRegion =
        x >= region.x &&
        x < region.x + region.w &&
        y >= region.y &&
        y < region.y + region.h;
      const c = inRegion ? regionColor : bgColor;
      png.data[idx] = c[0];
      png.data[idx + 1] = c[1];
      png.data[idx + 2] = c[2];
      png.data[idx + 3] = c[3];
    }
  }
  return PNG.sync.write(png);
}

describe('compareScreenshots', () => {
  beforeEach(() => {
    mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('returns 0 diff for identical images', async () => {
    const img = createTestPng(100, 100, [255, 0, 0, 255]);
    const baselinePath = join(TEST_DIR, 'baseline.png');
    const currentPath = join(TEST_DIR, 'current.png');
    const diffPath = join(TEST_DIR, 'diff.png');
    writeFileSync(baselinePath, img);
    writeFileSync(currentPath, img);

    const result = await compareScreenshots({
      baselinePath,
      currentPath,
      diffOutputPath: diffPath,
      threshold: 0.1,
      diffPixelRatio: 0.01,
      includeAntialiasing: false,
      masks: [],
    });

    expect(result.diffPixels).toBe(0);
    expect(result.diffPercentage).toBe(0);
    expect(result.totalPixels).toBe(10000);
  });

  it('detects pixel differences', async () => {
    const baseline = createTestPng(100, 100, [255, 0, 0, 255]);
    const current = createTestPng(100, 100, [0, 0, 255, 255]);
    const baselinePath = join(TEST_DIR, 'baseline.png');
    const currentPath = join(TEST_DIR, 'current.png');
    const diffPath = join(TEST_DIR, 'diff.png');
    writeFileSync(baselinePath, baseline);
    writeFileSync(currentPath, current);

    const result = await compareScreenshots({
      baselinePath,
      currentPath,
      diffOutputPath: diffPath,
      threshold: 0.1,
      diffPixelRatio: 0.01,
      includeAntialiasing: false,
      masks: [],
    });

    expect(result.diffPixels).toBeGreaterThan(0);
    expect(result.diffPercentage).toBeGreaterThan(0);
    expect(existsSync(diffPath)).toBe(true);
  });

  it('handles size mismatch gracefully', async () => {
    const baseline = createTestPng(100, 100);
    const current = createTestPng(200, 200);
    const baselinePath = join(TEST_DIR, 'baseline.png');
    const currentPath = join(TEST_DIR, 'current.png');
    const diffPath = join(TEST_DIR, 'diff.png');
    writeFileSync(baselinePath, baseline);
    writeFileSync(currentPath, current);

    const result = await compareScreenshots({
      baselinePath,
      currentPath,
      diffOutputPath: diffPath,
      threshold: 0.1,
      diffPixelRatio: 0.01,
      includeAntialiasing: false,
      masks: [],
    });

    expect(result.diffPercentage).toBe(1.0);
    expect(result.diffPixels).toBe(10000);
  });

  it('masks regions correctly', async () => {
    // Baseline: all red
    const baseline = createTestPng(100, 100, [255, 0, 0, 255]);
    // Current: red with a blue 20x20 square in top-left
    const current = createTestPngWithRegion(
      100,
      100,
      [255, 0, 0, 255],
      { x: 0, y: 0, w: 20, h: 20 },
      [0, 0, 255, 255],
    );

    const baselinePath = join(TEST_DIR, 'baseline.png');
    const currentPath = join(TEST_DIR, 'current.png');
    const diffPath = join(TEST_DIR, 'diff.png');
    writeFileSync(baselinePath, baseline);
    writeFileSync(currentPath, current);

    // Without mask — should detect diff
    const resultNoMask = await compareScreenshots({
      baselinePath,
      currentPath,
      diffOutputPath: diffPath,
      threshold: 0.1,
      diffPixelRatio: 0.01,
      includeAntialiasing: false,
      masks: [],
    });
    expect(resultNoMask.diffPixels).toBeGreaterThan(0);

    // With mask covering the changed region — should report 0 diff
    const resultMasked = await compareScreenshots({
      baselinePath,
      currentPath,
      diffOutputPath: diffPath,
      threshold: 0.1,
      diffPixelRatio: 0.01,
      includeAntialiasing: false,
      masks: [
        { name: 'test-mask', region: { x: 0, y: 0, width: 20, height: 20 } },
      ],
    });
    expect(resultMasked.diffPixels).toBe(0);
  });
});

describe.skipIf(!canUseSqlite)('BaselineManager', () => {
  let db: any;
  let manager: any;

  beforeEach(async () => {
    mkdirSync(TEST_DIR, { recursive: true });
    const { initDatabase } = await import('../../src/memory/db.js');
    const { BaselineManager } = await import('../../src/visual/baseline-manager.js');
    db = initDatabase(TEST_DB);
    manager = new BaselineManager(join(TEST_DIR, 'baselines'), db);

    const img = createTestPng(100, 100);
    writeFileSync(join(TEST_DIR, 'screenshot.png'), img);
  });

  afterEach(() => {
    db?.close();
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('saves and retrieves a baseline', () => {
    manager.saveBaseline(
      'test-flow',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
      true,
    );

    expect(manager.hasBaseline('test-flow', 'step-1')).toBe(true);
    const path = manager.getBaselinePath('test-flow', 'step-1');
    expect(path).toContain('step-1.png');
  });

  it('returns false for non-existent baseline', () => {
    expect(manager.hasBaseline('no-flow', 'no-step')).toBe(false);
    expect(manager.getBaselinePath('no-flow', 'no-step')).toBeNull();
  });

  it('pending baseline not visible until approved', () => {
    manager.saveBaseline(
      'test-flow',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
      false, // not auto-approved
    );

    expect(manager.hasBaseline('test-flow', 'step-1')).toBe(false);
    manager.approve('test-flow', 'step-1');
    expect(manager.hasBaseline('test-flow', 'step-1')).toBe(true);
  });

  it('approveAll approves all pending', () => {
    manager.saveBaseline(
      'test-flow',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
    );
    manager.saveBaseline(
      'test-flow',
      'step-2',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
    );

    const count = manager.approveAll();
    expect(count).toBe(2);
    expect(manager.hasBaseline('test-flow', 'step-1')).toBe(true);
    expect(manager.hasBaseline('test-flow', 'step-2')).toBe(true);
  });

  it('stores and retrieves mask regions', () => {
    const masks: ResolvedMask[] = [
      { name: 'Admin Bar', region: { x: 0, y: 0, width: 1280, height: 32 } },
    ];

    manager.saveBaseline(
      'test-flow',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      masks,
      { width: 1280, height: 720 },
      true,
    );

    const retrieved = manager.getMaskRegions('test-flow', 'step-1');
    expect(retrieved).toHaveLength(1);
    expect(retrieved[0].name).toBe('Admin Bar');
    expect(retrieved[0].region.height).toBe(32);
  });

  it('lists baselines with status', () => {
    manager.saveBaseline(
      'flow-a',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
      true,
    );
    manager.saveBaseline(
      'flow-b',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
    );

    const all = manager.list();
    expect(all).toHaveLength(2);

    const flowA = manager.list('flow-a');
    expect(flowA).toHaveLength(1);
    expect(flowA[0].status).toBe('approved');

    const flowB = manager.list('flow-b');
    expect(flowB).toHaveLength(1);
    expect(flowB[0].status).toBe('pending');
  });

  it('deletes baselines by flow', () => {
    manager.saveBaseline(
      'flow-a',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
      true,
    );
    manager.saveBaseline(
      'flow-b',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
      true,
    );

    const deleted = manager.deleteBaselines('flow-a');
    expect(deleted).toBe(1);
    expect(manager.hasBaseline('flow-a', 'step-1')).toBe(false);
    expect(manager.hasBaseline('flow-b', 'step-1')).toBe(true);
  });

  it('updates baseline with new version', () => {
    manager.saveBaseline(
      'test-flow',
      'step-1',
      join(TEST_DIR, 'screenshot.png'),
      [],
      { width: 1280, height: 720 },
      true,
    );

    // Create updated screenshot
    const newImg = createTestPng(100, 100, [0, 255, 0, 255]);
    const newPath = join(TEST_DIR, 'screenshot-new.png');
    writeFileSync(newPath, newImg);

    manager.update('test-flow', 'step-1', newPath, []);

    const baselines = manager.list('test-flow');
    expect(baselines).toHaveLength(1);
    expect(baselines[0].version).toBe(2);
  });
});

describe('WordPress Masks', () => {
  it('includes default WordPress masks', () => {
    expect(WP_DEFAULT_MASKS.length).toBeGreaterThanOrEqual(5);
    expect(WP_DEFAULT_MASKS.some((m) => m.name === 'WP Admin Bar')).toBe(true);
    expect(WP_DEFAULT_MASKS.some((m) => m.name === 'CAPTCHA')).toBe(true);
  });

  it('includes default WooCommerce masks', () => {
    expect(WOO_DEFAULT_MASKS.length).toBeGreaterThanOrEqual(4);
    expect(WOO_DEFAULT_MASKS.some((m) => m.name === 'Order Number')).toBe(true);
  });

  it('getMasksForStep merges all mask sources', () => {
    const config: VisualDiffConfig = {
      ...DEFAULT_VISUAL_CONFIG,
      maskRules: [
        { name: 'Custom Mask', selector: '.custom', type: 'ignore' },
      ],
    };

    const masks = getMasksForStep(config, 'some-flow');
    expect(masks.length).toBeGreaterThan(WP_DEFAULT_MASKS.length + WOO_DEFAULT_MASKS.length);
    expect(masks.some((m) => m.name === 'Custom Mask')).toBe(true);
    expect(masks.some((m) => m.name === 'WP Admin Bar')).toBe(true);
    expect(masks.some((m) => m.name === 'Order Number')).toBe(true);
  });
});

describe('Visual Config', () => {
  it('returns default config when no file exists', () => {
    const config = loadVisualConfig();
    expect(config.threshold).toBe(0.1);
    expect(config.diffPixelRatio).toBe(0.01);
    expect(config.viewportSize.width).toBe(1280);
  });

  it('merges overrides', () => {
    const config = loadVisualConfig({
      enabled: true,
      diffPixelRatio: 0.05,
    });
    expect(config.enabled).toBe(true);
    expect(config.diffPixelRatio).toBe(0.05);
    expect(config.threshold).toBe(0.1); // default unchanged
  });
});
