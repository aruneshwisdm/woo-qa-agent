import type { Evaluator, StepContext } from './evaluator.js';
import type { EvalResult } from '../core/types.js';

const WP_ERROR_PATTERNS = [
  { pattern: /<b>Warning<\/b>:/i, label: 'PHP Warning' },
  { pattern: /<b>Notice<\/b>:/i, label: 'PHP Notice' },
  { pattern: /<b>Fatal error<\/b>:/i, label: 'PHP Fatal Error' },
  { pattern: /class="woocommerce-error"/i, label: 'WooCommerce Error' },
  { pattern: /class="notice notice-error"/i, label: 'WP Admin Error Notice' },
  { pattern: /id="error-page"/i, label: 'WP Error Page' },
  { pattern: /class="wp-die-message"/i, label: 'WP Die Message' },
];

export class DomDiffEvaluator implements Evaluator {
  name = 'dom-diff';

  async runAfterStep(context: StepContext): Promise<EvalResult[]> {
    const results: EvalResult[] = [];

    try {
      const html = await context.page.content();

      for (const { pattern, label } of WP_ERROR_PATTERNS) {
        if (pattern.test(html)) {
          results.push({
            evaluator: this.name,
            passed: false,
            details: `${label} detected in page HTML`,
            severity: label.includes('Fatal') ? 'critical' : 'error',
          });
        }
      }

      if (results.length === 0) {
        results.push({
          evaluator: this.name,
          passed: true,
          details: 'No WordPress/WooCommerce errors detected',
          severity: 'info',
        });
      }
    } catch {
      // Page might be navigating
    }

    return results;
  }
}
