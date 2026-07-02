import type { Page } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const SCREENSHOT_DIR = './screenshots';

export async function captureScreenshot(page: Page, name: string): Promise<string> {
  await mkdir(SCREENSHOT_DIR, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${name}-${timestamp}.png`;
  const filepath = join(SCREENSHOT_DIR, filename);

  await page.screenshot({
    path: filepath,
    fullPage: false,
  });

  return filepath;
}
