import type { Page } from 'playwright';
import type { MaskRule, ResolvedMask, VisualDiffConfig } from '../core/types.js';
import { getFlowOverrides } from './config.js';

export const WP_DEFAULT_MASKS: MaskRule[] = [
  { name: 'WP Admin Bar', selector: '#wpadminbar', type: 'ignore' },
  { name: 'Nonce Fields', selector: 'input[type="hidden"][name*="nonce"]', type: 'ignore' },
  { name: 'CAPTCHA', selector: '.g-recaptcha, .h-captcha, .cf-turnstile', type: 'ignore' },
  { name: 'Live Chat', selector: '#tidio-chat, .intercom-lightweight-app, .crisp-client', type: 'ignore' },
  { name: 'Cookie Consent', selector: '.cookie-notice, #cookie-law-info-bar', type: 'ignore' },
];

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
      resolved.push({ name: rule.name, region: rule.region });
      continue;
    }

    if (rule.selector) {
      try {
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
      } catch {
        // Selector didn't match anything — skip
      }
    }
  }

  return resolved;
}

export function getMasksForStep(
  config: VisualDiffConfig,
  flowName: string,
): MaskRule[] {
  const masks: MaskRule[] = [
    ...WP_DEFAULT_MASKS,
    ...WOO_DEFAULT_MASKS,
    ...config.maskRules,
  ];

  const flowOverride = getFlowOverrides(flowName);
  if (flowOverride?.additionalMasks) {
    masks.push(...flowOverride.additionalMasks);
  }

  return masks;
}
