import { Command } from 'commander';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { FlowDefinitionSchema, type FlowDefinition } from './core/types.js';
import { loadConfig } from './core/config.js';
import { QAAgent } from './core/agent.js';
import { ConsoleReporter } from './reporter/console-reporter.js';
import { JsonReporter } from './reporter/json-reporter.js';
import { ReplayCache } from './memory/cache.js';

const program = new Command();

program
  .name('woo-qa')
  .description('AI-driven QA agent for WordPress/WooCommerce')
  .version('0.1.0');

program
  .command('run')
  .description('Run test flows')
  .argument('[flowPath]', 'Path to a flow YAML file')
  .option('--all', 'Run all flows in the flows/ directory')
  .option('--tag <tag>', 'Run flows matching a tag')
  .option('--headed', 'Show browser window', false)
  .option('--verbose', 'Show tier decisions per step', false)
  .option('--screenshot-on-failure', 'Capture screenshot on failure', true)
  .option('--screenshot-all', 'Capture screenshot on every step', false)
  .option('--max-tier <tier>', 'Maximum planner tier (0-3)', '3')
  .option('--wp-url <url>', 'WordPress site URL')
  .option('--json', 'Output JSON report', false)
  .action(async (flowPath: string | undefined, opts) => {
    const config = loadConfig({
      wpUrl: opts.wpUrl,
      headed: opts.headed,
      verbose: opts.verbose,
      screenshotOnFailure: opts.screenshotOnFailure,
      screenshotAll: opts.screenshotAll,
      maxTier: parseInt(opts.maxTier, 10) as 0 | 1 | 2 | 3,
    });

    const flows = loadFlows(flowPath, opts.all, opts.tag);
    if (flows.length === 0) {
      console.error('No flows found. Provide a path or use --all');
      process.exit(1);
    }

    const agent = new QAAgent(config);
    const consoleReporter = new ConsoleReporter();
    const jsonReporter = opts.json ? new JsonReporter() : null;

    const results = [];
    for (const flow of flows) {
      const result = await agent.runFlow(flow);
      results.push(result);
    }

    consoleReporter.reportMultiple(results);
    if (jsonReporter) jsonReporter.reportMultiple(results);

    agent.close();

    const allPassed = results.every((r) => r.status === 'passed');
    process.exit(allPassed ? 0 : 1);
  });

program
  .command('cache')
  .description('Manage replay cache')
  .option('--stats', 'Show cache statistics')
  .option('--clear', 'Clear the replay cache')
  .action((opts) => {
    const config = loadConfig();
    const cache = new ReplayCache(config.dbPath);

    if (opts.clear) {
      cache.clear();
      console.log('Cache cleared.');
    }

    if (opts.stats || !opts.clear) {
      const stats = cache.getStats();
      console.log('');
      console.log('  Cache Statistics:');
      console.log(`    Entries:    ${stats.total}`);
      console.log(`    Total uses: ${stats.totalUses}`);
      console.log(`    Failures:   ${stats.totalFailures}`);
      console.log('');
    }

    cache.close();
  });

program
  .command('env')
  .description('Manage WordPress environment')
  .option('--start', 'Start wp-env')
  .option('--stop', 'Stop wp-env')
  .option('--reset', 'Reset wp-env to clean state')
  .option('--status', 'Check wp-env status')
  .action(async (opts) => {
    const { wpEnvStart, wpEnvStop, wpEnvReset, wpEnvStatus } = await import('./wordpress/wp-env.js');

    if (opts.start) wpEnvStart();
    else if (opts.stop) wpEnvStop();
    else if (opts.reset) wpEnvReset();
    else {
      console.log(wpEnvStatus());
    }
  });

function loadFlows(flowPath?: string, all?: boolean, tag?: string): FlowDefinition[] {
  const flows: FlowDefinition[] = [];

  if (flowPath) {
    flows.push(loadFlowFile(resolve(flowPath)));
  } else if (all || tag) {
    const flowDir = resolve('flows');
    try {
      const files = readdirSync(flowDir).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));
      for (const file of files) {
        const flow = loadFlowFile(join(flowDir, file));
        if (!tag || flow.tags.includes(tag)) {
          flows.push(flow);
        }
      }
    } catch {
      console.error(`Could not read flows directory: ${flowDir}`);
    }
  }

  return flows;
}

function loadFlowFile(path: string): FlowDefinition {
  const raw = readFileSync(path, 'utf-8');
  const parsed = parseYaml(raw);
  return FlowDefinitionSchema.parse(parsed);
}

export { program };
