import { z } from 'zod';

export const ActionTypeSchema = z.enum([
  'navigate',
  'click',
  'fill',
  'select',
  'hover',
  'scroll',
  'verify_text',
  'verify_element',
  'verify_url',
  'wait',
  'screenshot',
]);

export type ActionType = z.infer<typeof ActionTypeSchema>;

export const PreconditionSchema = z.object({
  type: z.string(),
  product: z
    .object({
      name: z.string(),
      price: z.number(),
      stock: z.number().optional(),
    })
    .optional(),
  user: z
    .object({
      role: z.string(),
      username: z.string().optional(),
    })
    .optional(),
});

export type Precondition = z.infer<typeof PreconditionSchema>;

export const PostconditionSchema = z.object({
  type: z.string(),
  status: z.string().optional(),
  value: z.string().optional(),
});

export type Postcondition = z.infer<typeof PostconditionSchema>;

export const StepSchema = z.object({
  id: z.string(),
  action: ActionTypeSchema,
  target: z.string(),
  value: z.string().optional(),
  expect: z.string().optional(),
  timeout: z.number().optional(),
  critical: z.boolean().optional().default(false),
});

export type Step = z.infer<typeof StepSchema>;

export const FlowDefinitionSchema = z.object({
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()).default([]),
  preconditions: z.array(PreconditionSchema).default([]),
  steps: z.array(StepSchema).min(1),
  postconditions: z.array(PostconditionSchema).default([]),
});

export type FlowDefinition = z.infer<typeof FlowDefinitionSchema>;

export interface StepResult {
  stepId: string;
  status: 'passed' | 'failed' | 'skipped';
  plannerTier: 0 | 1 | 2 | 3;
  selector?: string;
  duration: number;
  screenshot?: string;
  error?: string;
}

export interface FlowResult {
  flowName: string;
  status: 'passed' | 'failed' | 'error';
  steps: StepResult[];
  evaluations: EvalResult[];
  duration: number;
  cost: CostBreakdown;
}

export interface EvalResult {
  evaluator: string;
  passed: boolean;
  details: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
}

export interface CostBreakdown {
  inputTokens: number;
  outputTokens: number;
  screenshotsAnalyzed: number;
  estimatedCostUsd: number;
}

export interface ElementSignature {
  tag: string;
  role?: string;
  name?: string;
  text?: string;
  ariaLabel?: string;
  testId?: string;
  classes?: string[];
  positionHash?: string;
  parentContext?: string;
}

export interface PlannerResult {
  selector: string;
  confidence: number;
  tier: 0 | 1 | 2 | 3;
  reasoning?: string;
}

export interface AgentConfig {
  wpUrl: string;
  anthropicApiKey?: string;
  headed: boolean;
  verbose: boolean;
  screenshotOnFailure: boolean;
  screenshotAll: boolean;
  maxTier: 0 | 1 | 2 | 3;
  timeout: number;
  dbPath: string;
  visual?: VisualDiffConfig;
}

export interface VisualDiffConfig {
  enabled: boolean;
  baselineDir: string;
  diffOutputDir: string;
  threshold: number;
  diffPixelRatio: number;
  includeAntialiasing: boolean;
  fullPage: boolean;
  captureOn: 'every_step' | 'verify_steps' | 'screenshot_steps' | 'custom';
  vlmVerify: boolean;
  vlmThreshold: number;
  maskRules: MaskRule[];
  viewportSize: { width: number; height: number };
  autoApprove: boolean;
}

export interface MaskRule {
  name: string;
  selector?: string;
  region?: { x: number; y: number; width: number; height: number };
  type: 'ignore' | 'blur';
}

export interface ResolvedMask {
  name: string;
  region: { x: number; y: number; width: number; height: number };
}

export interface VisualDiffResult {
  stepId: string;
  baselinePath: string;
  currentPath: string;
  diffPath: string;
  totalPixels: number;
  diffPixels: number;
  diffPercentage: number;
  threshold: number;
  passed: boolean;
  maskedRegions: string[];
  vlmVerdict?: VlmVisualVerdict;
}

export interface VlmVisualVerdict {
  isRegression: boolean;
  confidence: number;
  category:
    | 'layout_shift'
    | 'color_change'
    | 'missing_element'
    | 'new_element'
    | 'text_change'
    | 'dynamic_content'
    | 'font_rendering'
    | 'acceptable';
  description: string;
  affectedArea: string;
  severity: 'critical' | 'major' | 'minor' | 'cosmetic';
}

export interface BaselineInfo {
  flowName: string;
  stepId: string;
  baselinePath: string;
  status: 'pending' | 'approved' | 'rejected';
  version: number;
  viewportWidth: number;
  viewportHeight: number;
  createdAt: string;
  updatedAt: string;
}
