import type { Page } from 'playwright';
import type { Step, FlowDefinition, StepResult, EvalResult } from '../core/types.js';
import { DomDiffEvaluator } from './dom-diff.js';
import { ConsoleMonitorEvaluator } from './console-monitor.js';
import { HttpMonitorEvaluator } from './http-monitor.js';

export interface StepContext {
  page: Page;
  step: Step;
  flow: FlowDefinition;
  stepResult: StepResult;
}

export interface FlowContext {
  page: Page;
  flow: FlowDefinition;
  results: StepResult[];
}

export interface Evaluator {
  name: string;
  runAfterStep(context: StepContext): Promise<EvalResult[]>;
  runAfterFlow?(context: FlowContext): Promise<EvalResult[]>;
}

export function createDefaultEvaluators(): Evaluator[] {
  return [
    new DomDiffEvaluator(),
    new ConsoleMonitorEvaluator(),
    new HttpMonitorEvaluator(),
  ];
}

export async function runEvaluatorPipeline(
  evaluators: Evaluator[],
  context: StepContext,
): Promise<EvalResult[]> {
  const results = await Promise.all(
    evaluators.map((e) => e.runAfterStep(context).catch(() => [])),
  );

  return results.flat().sort((a, b) => severityOrder(b.severity) - severityOrder(a.severity));
}

function severityOrder(severity: EvalResult['severity']): number {
  const order = { critical: 4, error: 3, warning: 2, info: 1 };
  return order[severity] ?? 0;
}
