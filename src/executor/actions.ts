import type { Page } from 'playwright';
import type { Step } from '../core/types.js';

export async function executeAction(
  page: Page,
  step: Step,
  selector: string,
  timeout: number,
  baseUrl?: string,
): Promise<void> {
  const stepTimeout = step.timeout ?? timeout;

  switch (step.action) {
    case 'navigate': {
      let url: string;
      if (selector.startsWith('http')) {
        url = selector;
      } else if (baseUrl) {
        url = `${baseUrl.replace(/\/+$/, '')}${selector.startsWith('/') ? '' : '/'}${selector}`;
      } else {
        url = page.url().replace(/\/[^/]*$/, '') + selector;
      }
      await page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: stepTimeout,
      });
      break;
    }

    case 'click':
      await page.locator(selector).first().click({ timeout: stepTimeout });
      break;

    case 'fill': {
      if (!step.value) throw new Error(`Step ${step.id}: fill action requires a value`);
      const input = page.locator(selector).first();
      await input.fill(step.value, { timeout: stepTimeout });
      break;
    }

    case 'select': {
      if (!step.value) throw new Error(`Step ${step.id}: select action requires a value`);
      await page.locator(selector).first().selectOption({ label: step.value }, { timeout: stepTimeout });
      break;
    }

    case 'hover':
      await page.locator(selector).first().hover({ timeout: stepTimeout });
      break;

    case 'scroll':
      await page.locator(selector).first().scrollIntoViewIfNeeded({ timeout: stepTimeout });
      break;

    case 'verify_text': {
      const text = step.expect ?? step.target;
      await page.locator(`text=${text}`).first().waitFor({ state: 'visible', timeout: stepTimeout });
      break;
    }

    case 'verify_element':
      await page.locator(selector).first().waitFor({ state: 'visible', timeout: stepTimeout });
      break;

    case 'verify_url': {
      const expected = step.expect ?? step.target;
      await page.waitForURL(`**${expected}**`, { timeout: stepTimeout });
      break;
    }

    case 'wait':
      await page.waitForTimeout(stepTimeout);
      break;

    case 'screenshot':
      break;

    default:
      throw new Error(`Unknown action: ${step.action}`);
  }
}
