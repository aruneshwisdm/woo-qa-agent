import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { VisualDiffConfig, ResolvedMask } from '../core/types.js';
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

export interface CompareResult {
  diffPixels: number;
  totalPixels: number;
  diffPercentage: number;
  diffImagePath: string;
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

  await page.waitForLoadState('domcontentloaded');

  await page.screenshot({
    path: filepath,
    fullPage: config.fullPage,
  });

  return filepath;
}

export async function compareScreenshots(
  options: CompareOptions,
): Promise<CompareResult> {
  const baselineBuffer = await readFile(options.baselinePath);
  const currentBuffer = await readFile(options.currentPath);

  const baselineData = PNG.sync.read(baselineBuffer);
  const currentData = PNG.sync.read(currentBuffer);

  if (
    baselineData.width !== currentData.width ||
    baselineData.height !== currentData.height
  ) {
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

  const maskedBaseline = Buffer.from(baselineData.data);
  const maskedCurrent = Buffer.from(currentData.data);

  for (const mask of options.masks) {
    applyMask(maskedBaseline, width, height, mask.region);
    applyMask(maskedCurrent, width, height, mask.region);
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
      diffColor: [255, 0, 0],
      diffColorAlt: [0, 255, 0],
    },
  );

  await mkdir(dirname(options.diffOutputPath), { recursive: true });
  await writeFile(options.diffOutputPath, PNG.sync.write(diff));

  return {
    diffPixels,
    totalPixels,
    diffPercentage: totalPixels > 0 ? diffPixels / totalPixels : 0,
    diffImagePath: options.diffOutputPath,
  };
}

function applyMask(
  imageData: Buffer,
  imageWidth: number,
  imageHeight: number,
  region: { x: number; y: number; width: number; height: number },
): void {
  const maxY = Math.min(region.y + region.height, imageHeight);
  const maxX = Math.min(region.x + region.width, imageWidth);

  for (let y = Math.max(0, region.y); y < maxY; y++) {
    for (let x = Math.max(0, region.x); x < maxX; x++) {
      const idx = (y * imageWidth + x) * 4;
      imageData[idx] = 0;
      imageData[idx + 1] = 0;
      imageData[idx + 2] = 0;
      imageData[idx + 3] = 0;
    }
  }
}
