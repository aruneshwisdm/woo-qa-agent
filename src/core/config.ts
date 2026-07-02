import type { AgentConfig } from './types.js';

export function loadConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return {
    wpUrl: overrides.wpUrl ?? process.env.WP_URL ?? 'http://localhost:8889',
    anthropicApiKey: overrides.anthropicApiKey ?? process.env.ANTHROPIC_API_KEY,
    headed: overrides.headed ?? false,
    verbose: overrides.verbose ?? false,
    screenshotOnFailure: overrides.screenshotOnFailure ?? true,
    screenshotAll: overrides.screenshotAll ?? false,
    maxTier: overrides.maxTier ?? 3,
    timeout: overrides.timeout ?? 10000,
    dbPath: overrides.dbPath ?? './woo-qa-agent.db',
  };
}
