import { describe, it, expect } from 'vitest';
import { DomDiffEvaluator } from '../../src/evaluators/dom-diff.js';

describe('DomDiffEvaluator', () => {
  it('is instantiable', () => {
    const evaluator = new DomDiffEvaluator();
    expect(evaluator.name).toBe('dom-diff');
  });
});
