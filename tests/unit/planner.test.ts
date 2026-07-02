import { describe, it, expect } from 'vitest';
import { resolveWpSelector } from '../../src/wordpress/selectors.js';
import type { Step } from '../../src/core/types.js';

describe('resolveWpSelector', () => {
  it('resolves Billing First Name', () => {
    const step: Step = {
      id: 'test',
      action: 'fill',
      target: 'Billing First Name field',
      value: 'Test',
    };

    const selector = resolveWpSelector(step);
    expect(selector).toContain('#billing_first_name');
    expect(selector).toContain('#billing-first_name');
  });

  it('resolves Place Order', () => {
    const step: Step = {
      id: 'test',
      action: 'click',
      target: 'Place Order button',
    };

    const selector = resolveWpSelector(step);
    expect(selector).toContain('#place_order');
    expect(selector).toContain('.wc-block-components-checkout-place-order-button');
  });

  it('resolves Proceed to Checkout', () => {
    const step: Step = {
      id: 'test',
      action: 'click',
      target: 'Proceed to Checkout button',
    };

    const selector = resolveWpSelector(step);
    expect(selector).toContain('.checkout-button');
  });

  it('returns null for unknown targets', () => {
    const step: Step = {
      id: 'test',
      action: 'click',
      target: 'Some random button',
    };

    expect(resolveWpSelector(step)).toBeNull();
  });
});
