import { chromium, type Browser, type Page } from 'playwright';
import type { AgentConfig } from '../core/types.js';

export async function createBrowser(config: AgentConfig): Promise<{ browser: Browser; page: Page }> {
  const browser = await chromium.launch({
    headless: !config.headed,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true,
  });

  const page = await context.newPage();

  return { browser, page };
}
