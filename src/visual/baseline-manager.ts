import type Database from 'better-sqlite3';
import { copyFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import type { ResolvedMask, BaselineInfo, VisualDiffResult } from '../core/types.js';

export class BaselineManager {
  constructor(
    private baselineDir: string,
    private db: Database.Database,
  ) {}

  hasBaseline(flowName: string, stepId: string): boolean {
    const row = this.db
      .prepare(
        `SELECT id FROM visual_baselines
         WHERE flow_name = ? AND step_id = ? AND status = 'approved'
         LIMIT 1`,
      )
      .get(flowName, stepId);

    return row !== undefined;
  }

  getBaselinePath(flowName: string, stepId: string): string | null {
    const row = this.db
      .prepare(
        `SELECT baseline_path FROM visual_baselines
         WHERE flow_name = ? AND step_id = ? AND status = 'approved'
         LIMIT 1`,
      )
      .get(flowName, stepId) as { baseline_path: string } | undefined;

    return row?.baseline_path ?? null;
  }

  getMaskRegions(flowName: string, stepId: string): ResolvedMask[] {
    const row = this.db
      .prepare(
        `SELECT mask_regions FROM visual_baselines
         WHERE flow_name = ? AND step_id = ? AND status = 'approved'
         LIMIT 1`,
      )
      .get(flowName, stepId) as { mask_regions: string | null } | undefined;

    if (!row?.mask_regions) return [];
    return JSON.parse(row.mask_regions) as ResolvedMask[];
  }

  saveBaseline(
    flowName: string,
    stepId: string,
    screenshotPath: string,
    masks: ResolvedMask[],
    viewport: { width: number; height: number },
    autoApprove = false,
  ): void {
    const destDir = join(this.baselineDir, flowName);
    mkdirSync(destDir, { recursive: true });
    const destPath = join(destDir, `${stepId}.png`);

    copyFileSync(screenshotPath, destPath);

    const now = new Date().toISOString();
    const status = autoApprove ? 'approved' : 'pending';

    // Remove any existing pending/approved entry for this step
    this.db
      .prepare(
        `UPDATE visual_baselines SET status = 'rejected'
         WHERE flow_name = ? AND step_id = ? AND status IN ('pending', 'approved')`,
      )
      .run(flowName, stepId);

    this.db
      .prepare(
        `INSERT INTO visual_baselines
         (flow_name, step_id, baseline_path, mask_regions, viewport_width, viewport_height,
          status, approved_by, created_at, updated_at, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        flowName,
        stepId,
        destPath,
        JSON.stringify(masks),
        viewport.width,
        viewport.height,
        status,
        autoApprove ? 'auto' : null,
        now,
        now,
        this.getNextVersion(flowName, stepId),
      );
  }

  approve(flowName: string, stepId: string): boolean {
    const result = this.db
      .prepare(
        `UPDATE visual_baselines
         SET status = 'approved', approved_by = 'manual', updated_at = ?
         WHERE flow_name = ? AND step_id = ? AND status = 'pending'`,
      )
      .run(new Date().toISOString(), flowName, stepId);

    return result.changes > 0;
  }

  approveAll(): number {
    const result = this.db
      .prepare(
        `UPDATE visual_baselines
         SET status = 'approved', approved_by = 'manual', updated_at = ?
         WHERE status = 'pending'`,
      )
      .run(new Date().toISOString());

    return result.changes;
  }

  reject(flowName: string, stepId: string): boolean {
    const row = this.db
      .prepare(
        `SELECT baseline_path FROM visual_baselines
         WHERE flow_name = ? AND step_id = ? AND status = 'pending'`,
      )
      .get(flowName, stepId) as { baseline_path: string } | undefined;

    if (!row) return false;

    if (existsSync(row.baseline_path)) {
      unlinkSync(row.baseline_path);
    }

    const result = this.db
      .prepare(
        `UPDATE visual_baselines
         SET status = 'rejected', updated_at = ?
         WHERE flow_name = ? AND step_id = ? AND status = 'pending'`,
      )
      .run(new Date().toISOString(), flowName, stepId);

    return result.changes > 0;
  }

  update(
    flowName: string,
    stepId: string,
    newScreenshotPath: string,
    masks: ResolvedMask[],
  ): void {
    const existing = this.db
      .prepare(
        `SELECT id, viewport_width, viewport_height FROM visual_baselines
         WHERE flow_name = ? AND step_id = ? AND status = 'approved'`,
      )
      .get(flowName, stepId) as
      | { id: number; viewport_width: number; viewport_height: number }
      | undefined;

    if (!existing) return;

    const destDir = join(this.baselineDir, flowName);
    mkdirSync(destDir, { recursive: true });
    const destPath = join(destDir, `${stepId}.png`);
    copyFileSync(newScreenshotPath, destPath);

    const now = new Date().toISOString();

    // Mark old one as rejected
    this.db
      .prepare(
        `UPDATE visual_baselines SET status = 'rejected', updated_at = ?
         WHERE id = ?`,
      )
      .run(now, existing.id);

    // Insert new version
    this.db
      .prepare(
        `INSERT INTO visual_baselines
         (flow_name, step_id, baseline_path, mask_regions, viewport_width, viewport_height,
          status, approved_by, created_at, updated_at, version, previous_id)
         VALUES (?, ?, ?, ?, ?, ?, 'approved', 'auto', ?, ?, ?, ?)`,
      )
      .run(
        flowName,
        stepId,
        destPath,
        JSON.stringify(masks),
        existing.viewport_width,
        existing.viewport_height,
        now,
        now,
        this.getNextVersion(flowName, stepId),
        existing.id,
      );
  }

  list(flowName?: string): BaselineInfo[] {
    let query = `SELECT * FROM visual_baselines WHERE status IN ('pending', 'approved')`;
    const params: string[] = [];

    if (flowName) {
      query += ' AND flow_name = ?';
      params.push(flowName);
    }

    query += ' ORDER BY flow_name, step_id';

    const rows = this.db.prepare(query).all(...params) as Array<{
      flow_name: string;
      step_id: string;
      baseline_path: string;
      status: string;
      version: number;
      viewport_width: number;
      viewport_height: number;
      created_at: string;
      updated_at: string;
    }>;

    return rows.map((row) => ({
      flowName: row.flow_name,
      stepId: row.step_id,
      baselinePath: row.baseline_path,
      status: row.status as BaselineInfo['status'],
      version: row.version,
      viewportWidth: row.viewport_width,
      viewportHeight: row.viewport_height,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  recordDiff(
    result: VisualDiffResult,
    flowName: string,
    runId?: number,
  ): void {
    const baselineRow = this.db
      .prepare(
        `SELECT id FROM visual_baselines
         WHERE flow_name = ? AND step_id = ? AND status = 'approved'`,
      )
      .get(flowName, result.stepId) as { id: number } | undefined;

    this.db
      .prepare(
        `INSERT INTO visual_diff_history
         (run_id, flow_name, step_id, baseline_id, diff_percentage, diff_pixels,
          total_pixels, passed, vlm_verdict, diff_image_path, current_path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        runId ?? null,
        flowName,
        result.stepId,
        baselineRow?.id ?? null,
        result.diffPercentage,
        result.diffPixels,
        result.totalPixels,
        result.passed ? 1 : 0,
        result.vlmVerdict ? JSON.stringify(result.vlmVerdict) : null,
        result.diffPath,
        result.currentPath,
        new Date().toISOString(),
      );
  }

  deleteBaselines(flowName?: string): number {
    if (flowName) {
      const result = this.db
        .prepare('DELETE FROM visual_baselines WHERE flow_name = ?')
        .run(flowName);
      return result.changes;
    }

    const result = this.db.prepare('DELETE FROM visual_baselines').run();
    return result.changes;
  }

  private getNextVersion(flowName: string, stepId: string): number {
    const row = this.db
      .prepare(
        'SELECT MAX(version) as max_version FROM visual_baselines WHERE flow_name = ? AND step_id = ?',
      )
      .get(flowName, stepId) as { max_version: number | null } | undefined;

    return (row?.max_version ?? 0) + 1;
  }
}
