import type { Page } from 'playwright';
import type { Step, PlannerResult } from '../core/types.js';
import type { ReplayCache } from '../memory/cache.js';

export function trySystemOneReplay(
  cache: ReplayCache,
  flowName: string,
  step: Step,
  _page: Page,
): PlannerResult | null {
  const entry = cache.get(flowName, step.id);
  if (!entry) return null;

  cache.recordUse(flowName, step.id);

  return {
    selector: entry.selector,
    confidence: 0.95,
    tier: 0,
    reasoning: `Replayed from cache (used ${entry.useCount} times)`,
  };
}
