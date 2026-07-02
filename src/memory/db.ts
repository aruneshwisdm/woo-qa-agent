import Database from 'better-sqlite3';

export function initDatabase(dbPath: string): Database.Database {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS replay_cache (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      flow_name       TEXT NOT NULL,
      step_id         TEXT NOT NULL,
      target_desc     TEXT NOT NULL,
      selector        TEXT NOT NULL,
      signature       TEXT NOT NULL,
      last_used       TEXT NOT NULL,
      use_count       INTEGER DEFAULT 1,
      fail_count      INTEGER DEFAULT 0,
      created_at      TEXT NOT NULL,
      UNIQUE(flow_name, step_id)
    );

    CREATE TABLE IF NOT EXISTS run_history (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      flow_name       TEXT NOT NULL,
      started_at      TEXT NOT NULL,
      finished_at     TEXT,
      status          TEXT NOT NULL,
      steps_total     INTEGER,
      steps_passed    INTEGER,
      tier0_hits      INTEGER DEFAULT 0,
      tier1_hits      INTEGER DEFAULT 0,
      tier2_hits      INTEGER DEFAULT 0,
      cost_usd        REAL DEFAULT 0,
      result_json     TEXT
    );

    CREATE TABLE IF NOT EXISTS element_snapshots (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      flow_name       TEXT NOT NULL,
      step_id         TEXT NOT NULL,
      run_id          INTEGER REFERENCES run_history(id),
      dom_snippet     TEXT,
      a11y_snippet    TEXT,
      screenshot_path TEXT,
      created_at      TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visual_baselines (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      flow_name       TEXT NOT NULL,
      step_id         TEXT NOT NULL,
      baseline_path   TEXT NOT NULL,
      mask_regions    TEXT,
      viewport_width  INTEGER NOT NULL,
      viewport_height INTEGER NOT NULL,
      status          TEXT NOT NULL DEFAULT 'pending',
      approved_by     TEXT,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL,
      version         INTEGER DEFAULT 1,
      previous_id     INTEGER REFERENCES visual_baselines(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_visual_baselines_active
      ON visual_baselines(flow_name, step_id)
      WHERE status IN ('pending', 'approved');

    CREATE TABLE IF NOT EXISTS visual_diff_history (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id          INTEGER REFERENCES run_history(id),
      flow_name       TEXT NOT NULL,
      step_id         TEXT NOT NULL,
      baseline_id     INTEGER REFERENCES visual_baselines(id),
      diff_percentage REAL NOT NULL,
      diff_pixels     INTEGER NOT NULL,
      total_pixels    INTEGER NOT NULL,
      passed          INTEGER NOT NULL,
      vlm_verdict     TEXT,
      diff_image_path TEXT,
      current_path    TEXT,
      created_at      TEXT NOT NULL
    );
  `);

  return db;
}
