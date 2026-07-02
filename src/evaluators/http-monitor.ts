import type { Page, Response } from 'playwright';
import type { Evaluator, StepContext } from './evaluator.js';
import type { EvalResult } from '../core/types.js';

const SLOW_THRESHOLD_MS = 3000;

export class HttpMonitorEvaluator implements Evaluator {
  name = 'http';
  private failures: { url: string; status: number }[] = [];
  private slowRequests: { url: string; duration: number }[] = [];
  private requestCount = 0;
  private attached = new WeakSet<Page>();

  async runAfterStep(context: StepContext): Promise<EvalResult[]> {
    if (!this.attached.has(context.page)) {
      this.attachListeners(context.page);
    }

    const results: EvalResult[] = [];

    if (this.failures.length > 0) {
      const details = this.failures
        .slice(0, 3)
        .map((f) => `${f.status} ${new URL(f.url).pathname}`)
        .join(', ');
      results.push({
        evaluator: this.name,
        passed: false,
        details: `${this.failures.length} failed HTTP request(s): ${details}`,
        severity: 'error',
      });
    }

    for (const slow of this.slowRequests) {
      results.push({
        evaluator: this.name,
        passed: true,
        details: `Slow response: ${new URL(slow.url).pathname} (${(slow.duration / 1000).toFixed(1)}s)`,
        severity: 'warning',
      });
    }

    this.failures = [];
    this.slowRequests = [];
    this.requestCount = 0;

    return results;
  }

  private attachListeners(page: Page): void {
    this.attached.add(page);

    const requestTimings = new Map<string, number>();

    page.on('request', (req) => {
      requestTimings.set(req.url(), Date.now());
      this.requestCount++;
    });

    page.on('response', (response: Response) => {
      const status = response.status();
      const url = response.url();

      if (status >= 400) {
        this.failures.push({ url, status });
      }

      const start = requestTimings.get(url);
      if (start) {
        const duration = Date.now() - start;
        if (duration > SLOW_THRESHOLD_MS) {
          this.slowRequests.push({ url, duration });
        }
        requestTimings.delete(url);
      }
    });
  }
}
