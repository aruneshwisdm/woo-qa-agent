import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { VisualDiffConfig, MaskRule } from '../core/types.js';

export const DEFAULT_VISUAL_CONFIG: VisualDiffConfig = {
  enabled: false,
  baselineDir: './baselines',
  diffOutputDir: './diff-output',
  threshold: 0.1,
  diffPixelRatio: 0.01,
  includeAntialiasing: false,
  fullPage: false,
  captureOn: 'every_step',
  vlmVerify: true,
  vlmThreshold: 0.005,
  maskRules: [],
  viewportSize: { width: 1280, height: 720 },
  autoApprove: false,
};

interface RawVisualConfig {
  enabled?: boolean;
  threshold?: number;
  diffPixelRatio?: number;
  includeAntialiasing?: boolean;
  fullPage?: boolean;
  captureOn?: string;
  vlmVerify?: boolean;
  vlmThreshold?: number;
  baselineDir?: string;
  diffOutputDir?: string;
  autoApprove?: boolean;
  viewport?: { width?: number; height?: number };
  maskRules?: Array<{
    name: string;
    selector?: string;
    region?: { x: number; y: number; width: number; height: number };
    type?: string;
  }>;
  flowOverrides?: Record<
    string,
    {
      captureOn?: string;
      diffPixelRatio?: number;
      additionalMasks?: Array<{
        name: string;
        selector?: string;
        type?: string;
      }>;
    }
  >;
}

export function loadVisualConfig(
  overrides: Partial<VisualDiffConfig> = {},
): VisualDiffConfig {
  const configPath = resolve('.visual-config.yaml');
  let fileConfig: RawVisualConfig = {};

  if (existsSync(configPath)) {
    const raw = readFileSync(configPath, 'utf-8');
    fileConfig = (parseYaml(raw) as RawVisualConfig) ?? {};
  }

  const captureOn = (overrides.captureOn ?? fileConfig.captureOn ?? DEFAULT_VISUAL_CONFIG.captureOn) as VisualDiffConfig['captureOn'];

  const maskRules: MaskRule[] = [
    ...(fileConfig.maskRules ?? []).map((m) => ({
      name: m.name,
      selector: m.selector,
      region: m.region,
      type: (m.type ?? 'ignore') as MaskRule['type'],
    })),
    ...(overrides.maskRules ?? []),
  ];

  return {
    enabled: overrides.enabled ?? fileConfig.enabled ?? DEFAULT_VISUAL_CONFIG.enabled,
    baselineDir: overrides.baselineDir ?? fileConfig.baselineDir ?? DEFAULT_VISUAL_CONFIG.baselineDir,
    diffOutputDir: overrides.diffOutputDir ?? fileConfig.diffOutputDir ?? DEFAULT_VISUAL_CONFIG.diffOutputDir,
    threshold: overrides.threshold ?? fileConfig.threshold ?? DEFAULT_VISUAL_CONFIG.threshold,
    diffPixelRatio: overrides.diffPixelRatio ?? fileConfig.diffPixelRatio ?? DEFAULT_VISUAL_CONFIG.diffPixelRatio,
    includeAntialiasing: overrides.includeAntialiasing ?? fileConfig.includeAntialiasing ?? DEFAULT_VISUAL_CONFIG.includeAntialiasing,
    fullPage: overrides.fullPage ?? fileConfig.fullPage ?? DEFAULT_VISUAL_CONFIG.fullPage,
    captureOn,
    vlmVerify: overrides.vlmVerify ?? fileConfig.vlmVerify ?? DEFAULT_VISUAL_CONFIG.vlmVerify,
    vlmThreshold: overrides.vlmThreshold ?? fileConfig.vlmThreshold ?? DEFAULT_VISUAL_CONFIG.vlmThreshold,
    maskRules,
    viewportSize: {
      width: overrides.viewportSize?.width ?? fileConfig.viewport?.width ?? DEFAULT_VISUAL_CONFIG.viewportSize.width,
      height: overrides.viewportSize?.height ?? fileConfig.viewport?.height ?? DEFAULT_VISUAL_CONFIG.viewportSize.height,
    },
    autoApprove: overrides.autoApprove ?? fileConfig.autoApprove ?? DEFAULT_VISUAL_CONFIG.autoApprove,
  };
}

export function getFlowOverrides(
  flowName: string,
): { captureOn?: string; additionalMasks?: MaskRule[] } | null {
  const configPath = resolve('.visual-config.yaml');
  if (!existsSync(configPath)) return null;

  const raw = readFileSync(configPath, 'utf-8');
  const config = parseYaml(raw) as RawVisualConfig;
  const flowOverride = config.flowOverrides?.[flowName];
  if (!flowOverride) return null;

  return {
    captureOn: flowOverride.captureOn,
    additionalMasks: flowOverride.additionalMasks?.map((m) => ({
      name: m.name,
      selector: m.selector,
      type: (m.type ?? 'ignore') as MaskRule['type'],
    })),
  };
}
