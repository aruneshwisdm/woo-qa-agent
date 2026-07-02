import type { FlowResult } from '../core/types.js';

export interface Reporter {
  report(result: FlowResult): void;
  reportMultiple(results: FlowResult[]): void;
}
