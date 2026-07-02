import { describe, it, expect } from 'vitest';
import { computeSignature, matchSignatures } from '../../src/memory/signatures.js';

describe('computeSignature', () => {
  it('computes a signature from element properties', () => {
    const sig = computeSignature({
      tagName: 'BUTTON',
      role: 'button',
      name: 'Add to cart',
      textContent: 'Add to cart',
      ariaLabel: 'Add to cart',
    });

    expect(sig.tag).toBe('button');
    expect(sig.role).toBe('button');
    expect(sig.name).toBe('Add to cart');
    expect(sig.text).toBe('Add to cart');
  });

  it('truncates long text content', () => {
    const longText = 'x'.repeat(200);
    const sig = computeSignature({
      tagName: 'P',
      textContent: longText,
    });

    expect(sig.text!.length).toBe(100);
  });

  it('computes position hash from bounding box', () => {
    const sig = computeSignature({
      tagName: 'BUTTON',
      boundingBox: { x: 250, y: 350, width: 100, height: 40 },
    });

    expect(sig.positionHash).toBe('2:3');
  });
});

describe('matchSignatures', () => {
  it('returns 1.0 for identical signatures', () => {
    const sig = computeSignature({
      tagName: 'BUTTON',
      role: 'button',
      name: 'Submit',
      textContent: 'Submit',
      parentRole: 'form',
      boundingBox: { x: 100, y: 200, width: 80, height: 30 },
    });

    expect(matchSignatures(sig, sig)).toBe(1.0);
  });

  it('returns partial score for partially matching signatures', () => {
    const a = computeSignature({
      tagName: 'BUTTON',
      role: 'button',
      name: 'Submit',
    });

    const b = computeSignature({
      tagName: 'BUTTON',
      role: 'button',
      name: 'Send',
    });

    const score = matchSignatures(a, b);
    expect(score).toBeGreaterThan(0.3);
    expect(score).toBeLessThan(0.7);
  });

  it('returns low score for completely different signatures', () => {
    const a = computeSignature({
      tagName: 'BUTTON',
      role: 'button',
      name: 'Submit',
    });

    const b = computeSignature({
      tagName: 'INPUT',
      role: 'textbox',
      name: 'Email',
    });

    expect(matchSignatures(a, b)).toBeLessThan(0.3);
  });
});
