import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import type { AgentConfig, FlowDefinition, FlowResult, StepResult, EvalResult, CostBreakdown } from './types.js';
import { resolveStep } from '../planner/planner.js';
import { executeAction } from '../executor/actions.js';
import { captureScreenshot } from '../executor/screenshot.js';
import { runEvaluatorPipeline, createDefaultEvaluators } from '../evaluators/evaluator.js';
import { ReplayCache } from '../memory/cache.js';
import { BaselineManager } from '../visual/baseline-manager.js';
import { AIClient, createAIClient } from '../ai/client.js';

export class QAAgent {
  private config: AgentConfig;
  private cache: ReplayCache;
  private baselineManager?: BaselineManager;
  private aiClient?: AIClient;

  constructor(config: AgentConfig) {
    this.config = config;
    this.cache = new ReplayCache(config.dbPath);

    if (config.visual?.enabled) {
      this.baselineManager = new BaselineManager(
        config.visual.baselineDir,
        this.cache['db'],
      );

      if (config.visual.vlmVerify && config.anthropicApiKey) {
        this.aiClient = createAIClient(config);
      }
    }
  }

  async runFlow(flow: FlowDefinition): Promise<FlowResult> {
    const startTime = Date.now();
    const stepResults: StepResult[] = [];
    const evalResults: EvalResult[] = [];
    const cost: CostBreakdown = {
      inputTokens: 0,
      outputTokens: 0,
      screenshotsAnalyzed: 0,
      estimatedCostUsd: 0,
    };

    const browser = await chromium.launch({ headless: !this.config.headed });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const page = await context.newPage();

    const evaluators = createDefaultEvaluators(
      this.config.visual,
      this.baselineManager,
      this.aiClient,
    );

    try {
      for (const step of flow.steps) {
        const stepStart = Date.now();
        let stepResult: StepResult;

        try {
          const planResult = await resolveStep(
            page,
            step,
            flow,
            this.config,
            this.cache,
          );

          cost.inputTokens += planResult.tier > 0 ? 500 : 0;
          cost.outputTokens += planResult.tier > 0 ? 100 : 0;
          if (planResult.tier >= 2) cost.screenshotsAnalyzed++;

          await executeAction(page, step, planResult.selector, this.config.timeout, this.config.wpUrl);

          if (planResult.tier > 0) {
            this.cache.set(flow.name, step.id, step.target, planResult.selector, {
              tag: 'unknown',
              text: step.target,
            });
          }

          stepResult = {
            stepId: step.id,
            status: 'passed',
            plannerTier: planResult.tier,
            selector: planResult.selector,
            duration: Date.now() - stepStart,
          };
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);

          let screenshotPath: string | undefined;
          if (this.config.screenshotOnFailure) {
            screenshotPath = await captureScreenshot(
              page,
              `failure-${flow.name}-${step.id}`,
            );
          }

          stepResult = {
            stepId: step.id,
            status: 'failed',
            plannerTier: 0,
            duration: Date.now() - stepStart,
            error,
            screenshot: screenshotPath,
          };

          if (step.critical) {
            stepResults.push(stepResult);
            break;
          }
        }

        stepResults.push(stepResult);

        if (this.config.screenshotAll) {
          await captureScreenshot(page, `step-${flow.name}-${step.id}`);
        }

        const stepEvals = await runEvaluatorPipeline(evaluators, {
          page,
          step,
          flow,
          stepResult,
        });
        evalResults.push(...stepEvals);
      }
    } finally {
      await browser.close();
    }

    const allPassed = stepResults.every((s) => s.status === 'passed');
    cost.estimatedCostUsd = estimateCost(cost);

    return {
      flowName: flow.name,
      status: allPassed ? 'passed' : 'failed',
      steps: stepResults,
      evaluations: evalResults,
      duration: Date.now() - startTime,
      cost,
    };
  }

  close() {
    this.cache.close();
  }
}

function estimateCost(cost: CostBreakdown): number {
  const inputCostPer1M = 1.0; // Haiku pricing
  const outputCostPer1M = 5.0;
  const screenshotCostPer1M = 3.0; // Sonnet vision pricing

  return (
    (cost.inputTokens / 1_000_000) * inputCostPer1M +
    (cost.outputTokens / 1_000_000) * outputCostPer1M +
    cost.screenshotsAnalyzed * 0.01
  );
}
