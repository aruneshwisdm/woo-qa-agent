import type { Page } from 'playwright';
import type { Step, FlowDefinition, AgentConfig, PlannerResult } from '../core/types.js';
import { parseA11yTree } from '../ai/a11y-parser.js';
import { createAIClient } from '../ai/client.js';
import { buildA11yPrompt } from '../ai/prompts.js';

export async function tryA11yPlanner(
  page: Page,
  step: Step,
  flow: FlowDefinition,
  config: AgentConfig,
): Promise<PlannerResult | null> {
  try {
    const snapshot = await (page as any).accessibility.snapshot();
    if (!snapshot) return null;

    const treeText = parseA11yTree(snapshot);
    const prompt = buildA11yPrompt(treeText, step, flow);

    const client = createAIClient(config);
    const response = await client.chat('haiku', prompt);

    const parsed = JSON.parse(response);
    if (!parsed.selector) return null;

    return {
      selector: parsed.selector,
      confidence: parsed.confidence ?? 0.8,
      tier: 1,
      reasoning: parsed.reasoning,
    };
  } catch {
    return null;
  }
}
