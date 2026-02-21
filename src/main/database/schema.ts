import type Database from 'better-sqlite3'

export const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS console_logs (
    id TEXT PRIMARY KEY,
    level TEXT NOT NULL,
    message TEXT NOT NULL,
    source TEXT,
    line INTEGER,
    stack TEXT,
    timestamp INTEGER NOT NULL,
    target TEXT NOT NULL DEFAULT 'web_app'
  );

  CREATE TABLE IF NOT EXISTS network_logs (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    method TEXT NOT NULL,
    request_headers TEXT,
    request_body TEXT,
    status INTEGER,
    response_headers TEXT,
    response_body TEXT,
    duration_ms INTEGER,
    error TEXT,
    timestamp INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS snapshots (
    id TEXT PRIMARY KEY,
    target TEXT NOT NULL DEFAULT 'web_app',
    phase TEXT NOT NULL,
    image_data TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS annotations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    image_data TEXT,
    annotation_json TEXT NOT NULL,
    user_comment TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS context_store (
    uri TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    worker_role TEXT,
    worker_id TEXT,
    depends_on TEXT DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'pending',
    result_summary TEXT,
    priority INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agent_status (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    status TEXT NOT NULL,
    current_task TEXT,
    last_action TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orchestrator_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    reasoning TEXT,
    result TEXT,
    timestamp INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_console_timestamp ON console_logs(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_network_timestamp ON network_logs(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
  CREATE INDEX IF NOT EXISTS idx_orchestrator_timestamp ON orchestrator_logs(timestamp DESC);
`

export function initSchema(db: Database.Database): void {
  // Execute each statement separately to avoid issues with multi-statement exec
  const statements = SCHEMA_SQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0)

  for (const stmt of statements) {
    db.prepare(stmt).run()
  }
}
