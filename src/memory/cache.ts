import type Database from 'better-sqlite3';
import type { ElementSignature } from '../core/types.js';
import { initDatabase } from './db.js';

export interface CacheEntry {
  selector: string;
  signature: ElementSignature;
  useCount: number;
  failCount: number;
  lastUsed: string;
}

export class ReplayCache {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = initDatabase(dbPath);
  }

  get(flowName: string, stepId: string): CacheEntry | null {
    const row = this.db
      .prepare('SELECT * FROM replay_cache WHERE flow_name = ? AND step_id = ?')
      .get(flowName, stepId) as Record<string, unknown> | undefined;

    if (!row) return null;

    return {
      selector: row.selector as string,
      signature: JSON.parse(row.signature as string) as ElementSignature,
      useCount: row.use_count as number,
      failCount: row.fail_count as number,
      lastUsed: row.last_used as string,
    };
  }

  set(
    flowName: string,
    stepId: string,
    targetDesc: string,
    selector: string,
    signature: ElementSignature,
  ): void {
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO replay_cache (flow_name, step_id, target_desc, selector, signature, last_used, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(flow_name, step_id) DO UPDATE SET
           selector = excluded.selector,
           signature = excluded.signature,
           last_used = excluded.last_used,
           use_count = use_count + 1`,
      )
      .run(flowName, stepId, targetDesc, selector, JSON.stringify(signature), now, now);
  }

  recordUse(flowName: string, stepId: string): void {
    this.db
      .prepare(
        'UPDATE replay_cache SET use_count = use_count + 1, last_used = ? WHERE flow_name = ? AND step_id = ?',
      )
      .run(new Date().toISOString(), flowName, stepId);
  }

  recordFailure(flowName: string, stepId: string): void {
    this.db
      .prepare(
        'UPDATE replay_cache SET fail_count = fail_count + 1 WHERE flow_name = ? AND step_id = ?',
      )
      .run(flowName, stepId);
  }

  getStats(): { total: number; totalUses: number; totalFailures: number } {
    const row = this.db
      .prepare('SELECT COUNT(*) as total, SUM(use_count) as uses, SUM(fail_count) as failures FROM replay_cache')
      .get() as Record<string, number>;

    return {
      total: row.total ?? 0,
      totalUses: row.uses ?? 0,
      totalFailures: row.failures ?? 0,
    };
  }

  clear(): void {
    this.db.prepare('DELETE FROM replay_cache').run();
  }

  saveRunResult(flowName: string, resultJson: string, status: string, cost: number): void {
    this.db
      .prepare(
        `INSERT INTO run_history (flow_name, started_at, status, cost_usd, result_json)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(flowName, new Date().toISOString(), status, cost, resultJson);
  }

  close(): void {
    this.db.close();
  }
}
