import type { Page } from 'playwright';
import type { Step, FlowDefinition, AgentConfig, PlannerResult } from '../core/types.js';
import { trySystemOneReplay } from './system1-replay.js';
import { tryA11yPlanner } from './a11y-planner.js';
import { tryVlmPlanner } from './vlm-planner.js';
import type { ReplayCache } from '../memory/cache.js';

export async function resolveStep(
  page: Page,
  step: Step,
  flow: FlowDefinition,
  config: AgentConfig,
  cache: ReplayCache,
): Promise<PlannerResult> {
  if (step.action === 'navigate' || step.action === 'wait' || step.action === 'screenshot') {
    return { selector: step.target, confidence: 1.0, tier: 0 };
  }

  // Tier 0: System 1 — deterministic replay from cache
  const cached = trySystemOneReplay(cache, flow.name, step, page);
  if (cached) {
    if (config.verbose) {
      console.log(`  [tier 0] cache hit for ${step.id}`);
    }
    return cached;
  }

  if (config.maxTier < 1) {
    throw new Error(`No cache entry for ${step.id} and maxTier=0`);
  }

  // Tier 1: System 1.5 — accessibility tree + text LLM
  if (config.anthropicApiKey) {
    const a11yResult = await tryA11yPlanner(page, step, flow, config);
    if (a11yResult && a11yResult.confidence >= 0.7) {
      if (config.verbose) {
        console.log(`  [tier 1] a11y resolved ${step.id}: ${a11yResult.selector}`);
      }
      return a11yResult;
    }
  }

  if (config.maxTier < 2) {
    throw new Error(`Could not resolve ${step.id} within maxTier=${config.maxTier}`);
  }

  // Tier 2: System 2 — VLM screenshot analysis
  if (config.anthropicApiKey) {
    const vlmResult = await tryVlmPlanner(page, step, flow, config);
    if (vlmResult && vlmResult.confidence >= 0.6) {
      if (config.verbose) {
        console.log(`  [tier 2] VLM resolved ${step.id}: ${vlmResult.selector}`);
      }
      return vlmResult;
    }
  }

  // Fallback: use WordPress hardcoded selectors
  const { resolveWpSelector } = await import('../wordpress/selectors.js');
  const wpSelector = resolveWpSelector(step);
  if (wpSelector) {
    return { selector: wpSelector, confidence: 0.8, tier: 0, reasoning: 'WP hardcoded selector' };
  }

  throw new Error(`Failed to resolve element for step ${step.id}: "${step.target}"`);
}
