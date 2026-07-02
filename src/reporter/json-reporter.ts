import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Reporter } from './reporter.js';
import type { FlowResult } from '../core/types.js';

export class JsonReporter implements Reporter {
  private outputDir: string;

  constructor(outputDir = './reports') {
    this.outputDir = outputDir;
  }

  report(result: FlowResult): void {
    mkdirSync(this.outputDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${result.flowName}-${timestamp}.json`;
    const filepath = join(this.outputDir, filename);

    writeFileSync(filepath, JSON.stringify(result, null, 2));
    console.log(`  Report saved: ${filepath}`);
  }

  reportMultiple(results: FlowResult[]): void {
    for (const result of results) {
      this.report(result);
    }
  }
}
