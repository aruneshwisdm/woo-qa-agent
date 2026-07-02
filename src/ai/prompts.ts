import type { Step, FlowDefinition } from '../core/types.js';

export function buildA11yPrompt(
  a11yTree: string,
  step: Step,
  flow: FlowDefinition,
): string {
  return `You are a test automation agent for a WordPress/WooCommerce website.
Given this accessibility tree, find the element matching the description and return a Playwright selector.

Page accessibility tree:
${a11yTree}

Find element: "${step.target}"
Action to perform: ${step.action}
Context: Step ${step.id} of flow "${flow.name}" — ${flow.description}

Return ONLY a valid JSON object with no additional text:
{
  "selector": "getByRole('button', { name: 'Add to cart' })",
  "confidence": 0.95,
  "reasoning": "Found button with exact text match"
}

Rules:
- Prefer getByRole selectors (most resilient)
- Fall back to getByText or getByLabel
- Use CSS selectors only as last resort
- confidence should be 0.0-1.0 based on how certain you are`;
}

export function buildVlmPrompt(step: Step, flow: FlowDefinition): string {
  return `You are a QA agent testing a WordPress/WooCommerce website.
You need to find a specific UI element to interact with.

Find element: "${step.target}"
Action to perform: ${step.action}${step.value ? `\nValue to use: "${step.value}"` : ''}
Context: Testing "${flow.name}" — this is step ${step.id}
${flow.description}

Look at the screenshot and return ONLY a valid JSON object:
{
  "selector": "css=#place_order",
  "fallback_selector": "button:has-text('Place order')",
  "confidence": 0.90,
  "reasoning": "Found the Place Order button at bottom of checkout form"
}

Rules:
- Identify the element visually in the screenshot
- Return the most specific CSS selector or Playwright selector
- Include a fallback selector using text content
- confidence should be 0.0-1.0`;
}
