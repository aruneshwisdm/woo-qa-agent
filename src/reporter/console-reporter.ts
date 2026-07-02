import chalk from 'chalk';
import type { Reporter } from './reporter.js';
import type { FlowResult, StepResult, EvalResult } from '../core/types.js';

const TIER_LABELS: Record<number, string> = {
  0: 'cache',
  1: 'a11y',
  2: 'vlm',
  3: 'opus',
};

export class ConsoleReporter implements Reporter {
  report(result: FlowResult): void {
    this.printHeader(result);
    this.printSteps(result.steps);
    this.printEvaluations(result.evaluations);
    this.printSummary(result);
  }

  reportMultiple(results: FlowResult[]): void {
    console.log('');
    console.log(chalk.bold('  WooQA Agent — Run Summary'));
    console.log(chalk.dim('  ─'.repeat(25)));
    console.log('');

    for (const result of results) {
      this.report(result);
      console.log('');
    }

    const passed = results.filter((r) => r.status === 'passed').length;
    const total = results.length;
    const totalCost = results.reduce((sum, r) => sum + r.cost.estimatedCostUsd, 0);

    console.log(chalk.dim('  ═'.repeat(25)));
    console.log(
      `  Overall: ${passed === total ? chalk.green(`${passed}/${total} PASSED`) : chalk.red(`${passed}/${total} PASSED`)}`,
    );
    console.log(`  Total cost: $${totalCost.toFixed(4)}`);
  }

  private printHeader(result: FlowResult): void {
    console.log('');
    console.log(chalk.dim('  ┌' + '─'.repeat(46) + '┐'));
    console.log(chalk.dim('  │') + chalk.bold(`  WooQA Agent v0.1.0`.padEnd(46)) + chalk.dim('│'));
    console.log(chalk.dim('  │') + `  Flow: ${result.flowName}`.padEnd(46) + chalk.dim('│'));
    console.log(chalk.dim('  └' + '─'.repeat(46) + '┘'));
    console.log('');
  }

  private printSteps(steps: StepResult[]): void {
    for (const step of steps) {
      const icon = step.status === 'passed' ? chalk.green('✓') : chalk.red('✗');
      const tier = chalk.dim(`[${TIER_LABELS[step.plannerTier] ?? '?'}]`);
      const duration = chalk.dim(`${step.duration}ms`);
      const id = step.stepId.padEnd(24);

      if (step.status === 'failed') {
        console.log(`  ${icon} ${chalk.red(id)} ${tier} ${duration}`);
        if (step.error) {
          console.log(chalk.red(`      ${step.error}`));
        }
      } else {
        console.log(`  ${icon} ${id} ${tier} ${duration}`);
      }
    }
  }

  private printEvaluations(evals: EvalResult[]): void {
    if (evals.length === 0) return;

    console.log('');
    console.log('  Evaluations:');
    for (const e of evals) {
      const icon =
        e.severity === 'warning'
          ? chalk.yellow('⚠')
          : e.passed
            ? chalk.green('✓')
            : chalk.red('✗');
      console.log(`    ${icon} ${e.evaluator}: ${e.details}`);
    }
  }

  private printSummary(result: FlowResult): void {
    const passed = result.steps.filter((s) => s.status === 'passed').length;
    const total = result.steps.length;

    const tierCounts = { cache: 0, a11y: 0, vlm: 0, opus: 0 };
    for (const step of result.steps) {
      const key = TIER_LABELS[step.plannerTier] as keyof typeof tierCounts;
      if (key) tierCounts[key]++;
    }

    console.log('');
    console.log(chalk.dim('  ' + '─'.repeat(38)));
    console.log(
      `  Result:    ${result.status === 'passed' ? chalk.green('PASSED') : chalk.red('FAILED')} (${passed}/${total} steps)`,
    );
    console.log(`  Duration:  ${(result.duration / 1000).toFixed(1)}s`);
    console.log(
      `  Tiers:     cache: ${tierCounts.cache} | a11y: ${tierCounts.a11y} | vlm: ${tierCounts.vlm}`,
    );
    console.log(`  Cost:      $${result.cost.estimatedCostUsd.toFixed(4)}`);
    console.log(chalk.dim('  ' + '─'.repeat(38)));
  }
}
