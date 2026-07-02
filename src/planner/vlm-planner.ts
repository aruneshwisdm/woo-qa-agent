import type { Page } from 'playwright';
import type { Step, FlowDefinition, AgentConfig, PlannerResult } from '../core/types.js';
import { createAIClient } from '../ai/client.js';
import { buildVlmPrompt } from '../ai/prompts.js';

export async function tryVlmPlanner(
  page: Page,
  step: Step,
  flow: FlowDefinition,
  config: AgentConfig,
): Promise<PlannerResult | null> {
  try {
    const screenshotBuffer = await page.screenshot({ type: 'png' });
    const base64 = screenshotBuffer.toString('base64');

    const prompt = buildVlmPrompt(step, flow);
    const client = createAIClient(config);
    const response = await client.chatWithImage('sonnet', prompt, base64);

    const parsed = JSON.parse(response);
    if (!parsed.selector) return null;

    return {
      selector: parsed.selector,
      confidence: parsed.confidence ?? 0.7,
      tier: 2,
      reasoning: parsed.reasoning,
    };
  } catch {
    return null;
  }
}
