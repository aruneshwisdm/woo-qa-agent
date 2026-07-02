import type { Evaluator, StepContext, FlowContext } from './evaluator.js';
import type { EvalResult, VisualDiffConfig } from '../core/types.js';
import type { BaselineManager } from '../visual/baseline-manager.js';
import { captureForComparison, compareScreenshots } from '../visual/comparator.js';
import { resolveMasks, getMasksForStep } from '../visual/masking.js';
import {
  vlmCompareScreenshots,
  buildVisualComparisonPrompt,
} from '../visual/vlm-comparator.js';
import type { AIClient } from '../ai/client.js';

export class VisualDiffEvaluator implements Evaluator {
  name = 'Visual Diff';

  constructor(
    private config: VisualDiffConfig,
    private baselineManager: BaselineManager,
    private aiClient?: AIClient,
  ) {}

  async runAfterStep(context: StepContext): Promise<EvalResult[]> {
    if (!this.shouldCapture(context)) return [];

    const { page, step, flow } = context;
    const results: EvalResult[] = [];

    const currentPath = await captureForComparison(
      page,
      this.config,
      flow.name,
      step.id,
    );

    if (!this.baselineManager.hasBaseline(flow.name, step.id)) {
      const masks = await resolveMasks(
        page,
        getMasksForStep(this.config, flow.name),
      );
      this.baselineManager.saveBaseline(
        flow.name,
        step.id,
        currentPath,
        masks,
        this.config.viewportSize,
        this.config.autoApprove,
      );
      results.push({
        evaluator: this.name,
        passed: true,
        details: `New baseline captured for ${flow.name}/${step.id} (${this.config.autoApprove ? 'auto-approved' : 'pending approval'})`,
        severity: 'info',
      });
      return results;
    }

    const baselinePath = this.baselineManager.getBaselinePath(
      flow.name,
      step.id,
    )!;
    const storedMasks = this.baselineManager.getMaskRegions(
      flow.name,
      step.id,
    );

    const diffResult = await compareScreenshots({
      baselinePath,
      currentPath,
      diffOutputPath: currentPath.replace('-current.png', '-diff.png'),
      threshold: this.config.threshold,
      diffPixelRatio: this.config.diffPixelRatio,
      includeAntialiasing: this.config.includeAntialiasing,
      masks: storedMasks,
    });

    if (diffResult.diffPercentage <= this.config.diffPixelRatio) {
      results.push({
        evaluator: this.name,
        passed: true,
        details: `Visual diff: ${(diffResult.diffPercentage * 100).toFixed(3)}% (threshold: ${(this.config.diffPixelRatio * 100).toFixed(1)}%)`,
        severity: 'info',
      });

      this.baselineManager.recordDiff(
        {
          stepId: step.id,
          baselinePath,
          currentPath,
          diffPath: diffResult.diffImagePath,
          totalPixels: diffResult.totalPixels,
          diffPixels: diffResult.diffPixels,
          diffPercentage: diffResult.diffPercentage,
          threshold: this.config.diffPixelRatio,
          passed: true,
          maskedRegions: storedMasks.map((m) => m.name),
        },
        flow.name,
      );

      return results;
    }

    // Above threshold — try VLM if enabled
    if (
      this.config.vlmVerify &&
      this.aiClient &&
      diffResult.diffPercentage >= this.config.vlmThreshold
    ) {
      try {
        const prompt = buildVisualComparisonPrompt(
          flow.name,
          step.id,
          step.target,
          diffResult.diffPercentage,
          storedMasks.map((m) => m.name),
        );

        const verdict = await vlmCompareScreenshots(
          this.aiClient,
          baselinePath,
          currentPath,
          prompt,
        );

        this.baselineManager.recordDiff(
          {
            stepId: step.id,
            baselinePath,
            currentPath,
            diffPath: diffResult.diffImagePath,
            totalPixels: diffResult.totalPixels,
            diffPixels: diffResult.diffPixels,
            diffPercentage: diffResult.diffPercentage,
            threshold: this.config.diffPixelRatio,
            passed: !verdict.isRegression,
            maskedRegions: storedMasks.map((m) => m.name),
            vlmVerdict: verdict,
          },
          flow.name,
        );

        if (!verdict.isRegression) {
          results.push({
            evaluator: this.name,
            passed: true,
            details: `Visual diff: ${(diffResult.diffPercentage * 100).toFixed(2)}% — VLM: "${verdict.category}" (${verdict.description})`,
            severity: 'info',
          });
        } else {
          results.push({
            evaluator: this.name,
            passed: false,
            details: `Visual regression: ${verdict.description} [${verdict.category}] — ${(diffResult.diffPercentage * 100).toFixed(2)}% pixels changed. Diff: ${diffResult.diffImagePath}`,
            severity:
              verdict.severity === 'critical'
                ? 'critical'
                : verdict.severity === 'major'
                  ? 'error'
                  : 'warning',
          });
        }

        return results;
      } catch {
        // VLM failed — fall through to pixel-only verdict
      }
    }

    // No VLM or VLM failed — report pixel diff
    this.baselineManager.recordDiff(
      {
        stepId: step.id,
        baselinePath,
        currentPath,
        diffPath: diffResult.diffImagePath,
        totalPixels: diffResult.totalPixels,
        diffPixels: diffResult.diffPixels,
        diffPercentage: diffResult.diffPercentage,
        threshold: this.config.diffPixelRatio,
        passed: false,
        maskedRegions: storedMasks.map((m) => m.name),
      },
      flow.name,
    );

    results.push({
      evaluator: this.name,
      passed: false,
      details: `Visual diff: ${(diffResult.diffPercentage * 100).toFixed(2)}% pixels changed (threshold: ${(this.config.diffPixelRatio * 100).toFixed(1)}%). Diff: ${diffResult.diffImagePath}`,
      severity: diffResult.diffPercentage > 0.05 ? 'error' : 'warning',
    });

    return results;
  }

  async runAfterFlow?(context: FlowContext): Promise<EvalResult[]> {
    return [];
  }

  private shouldCapture(context: StepContext): boolean {
    switch (this.config.captureOn) {
      case 'every_step':
        return true;
      case 'verify_steps':
        return context.step.action.startsWith('verify_');
      case 'screenshot_steps':
        return context.step.action === 'screenshot';
      default:
        return true;
    }
  }
}
