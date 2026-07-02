import { readFile } from 'node:fs/promises';
import type { AIClient } from '../ai/client.js';
import type { VlmVisualVerdict } from '../core/types.js';

export function buildVisualComparisonPrompt(
  flowName: string,
  stepId: string,
  stepDescription: string,
  diffPercentage: number,
  maskedRegions: string[],
): string {
  return `You are a visual regression testing expert analyzing two screenshots of a WordPress/WooCommerce page.

CONTEXT:
- Test flow: "${flowName}"
- Step: "${stepId}" — ${stepDescription}
- Pixel diff: ${(diffPercentage * 100).toFixed(2)}% of pixels changed
- Already masked (excluded from diff): ${maskedRegions.join(', ') || 'none'}

IMAGE 1: The approved BASELINE screenshot (expected appearance)
IMAGE 2: The CURRENT screenshot (what the page looks like now)

Analyze the visual differences between these two screenshots.

CLASSIFICATION RULES:
- "dynamic_content": Text that naturally changes (dates, counts, prices from live data)
- "font_rendering": Sub-pixel font differences from OS/browser rendering
- "layout_shift": Elements moved position or changed size
- "color_change": Background, text, or border colors changed
- "missing_element": An element present in baseline is gone
- "new_element": A new element appeared that wasn't in baseline
- "text_change": Static text content changed
- "acceptable": Change is cosmetic and non-functional

SEVERITY RULES:
- "critical": Checkout/payment broken, key CTA missing, page layout destroyed
- "major": Significant layout shift, wrong colors on primary elements, missing product info
- "minor": Small spacing changes, secondary element styling differences
- "cosmetic": Sub-pixel shifts, font weight slight differences, box-shadow changes

Return ONLY a JSON object:
{
  "isRegression": true,
  "confidence": 0.95,
  "category": "layout_shift",
  "description": "One sentence describing what changed",
  "affectedArea": "Which part of the page is affected",
  "severity": "major"
}`;
}

export async function vlmCompareScreenshots(
  client: AIClient,
  baselinePath: string,
  currentPath: string,
  prompt: string,
): Promise<VlmVisualVerdict> {
  const baselineB64 = (await readFile(baselinePath)).toString('base64');
  const currentB64 = (await readFile(currentPath)).toString('base64');

  const response = await client.chatWithImages('sonnet', prompt, [
    { base64: baselineB64, mediaType: 'image/png' },
    { base64: currentB64, mediaType: 'image/png' },
  ]);

  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      isRegression: true,
      confidence: 0.5,
      category: 'acceptable',
      description: 'Could not parse VLM response',
      affectedArea: 'unknown',
      severity: 'minor',
    };
  }

  return JSON.parse(jsonMatch[0]) as VlmVisualVerdict;
}
