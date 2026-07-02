import { describe, it, expect } from 'vitest';
import { parseA11yTree } from '../../src/ai/a11y-parser.js';

describe('parseA11yTree', () => {
  it('renders a simple tree', () => {
    const snapshot = {
      role: 'WebArea',
      name: 'Shop',
      children: [
        {
          role: 'navigation',
          name: 'Main Menu',
          children: [
            { role: 'link', name: 'Home' },
            { role: 'link', name: 'Shop' },
          ],
        },
        {
          role: 'main',
          children: [
            { role: 'heading', name: 'Shop', level: 1 },
            { role: 'button', name: 'Add to cart' },
          ],
        },
      ],
    };

    const result = parseA11yTree(snapshot);

    expect(result).toContain('[WebArea] "Shop"');
    expect(result).toContain('[navigation] "Main Menu"');
    expect(result).toContain('[link] "Home"');
    expect(result).toContain('[heading level=1] "Shop"');
    expect(result).toContain('[button] "Add to cart"');
  });

  it('skips presentation and none roles', () => {
    const snapshot = {
      role: 'WebArea',
      name: 'Page',
      children: [
        { role: 'none', name: '' },
        { role: 'presentation' },
        { role: 'button', name: 'Click me' },
      ],
    };

    const result = parseA11yTree(snapshot);
    expect(result).not.toContain('[none]');
    expect(result).not.toContain('[presentation]');
    expect(result).toContain('[button] "Click me"');
  });

  it('respects max depth', () => {
    const deep = {
      role: 'WebArea',
      name: 'Page',
      children: [
        {
          role: 'main',
          children: [
            {
              role: 'region',
              children: [{ role: 'button', name: 'Deep' }],
            },
          ],
        },
      ],
    };

    const shallow = parseA11yTree(deep, 1);
    expect(shallow).toContain('[WebArea]');
    expect(shallow).toContain('[main]');
    expect(shallow).not.toContain('[region]');
  });
});
