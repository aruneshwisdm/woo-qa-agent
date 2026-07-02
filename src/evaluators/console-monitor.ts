import type { Page, ConsoleMessage } from 'playwright';
import type { Evaluator, StepContext } from './evaluator.js';
import type { EvalResult } from '../core/types.js';

const NOISE_PATTERNS = [
  /Download the React DevTools/,
  /React does not recognize the/,
  /componentWillMount has been renamed/,
  /componentWillReceiveProps has been renamed/,
  /Failed to load resource.*favicon/,
];

export class ConsoleMonitorEvaluator implements Evaluator {
  name = 'console';
  private errors: string[] = [];
  private attached = new WeakSet<Page>();

  async runAfterStep(context: StepContext): Promise<EvalResult[]> {
    if (!this.attached.has(context.page)) {
      this.attachListeners(context.page);
    }

    const results: EvalResult[] = [];
    const realErrors = this.errors.filter(
      (msg) => !NOISE_PATTERNS.some((p) => p.test(msg)),
    );

    if (realErrors.length > 0) {
      results.push({
        evaluator: this.name,
        passed: false,
        details: `${realErrors.length} JS error(s): ${realErrors.slice(0, 3).join('; ')}`,
        severity: 'error',
      });
    }

    this.errors = [];
    return results;
  }

  private attachListeners(page: Page): void {
    this.attached.add(page);

    page.on('console', (msg: ConsoleMessage) => {
      if (msg.type() === 'error') {
        this.errors.push(msg.text());
      }
    });

    page.on('pageerror', (err: Error) => {
      this.errors.push(err.message);
    });
  }
}
