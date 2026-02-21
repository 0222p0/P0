import { getDb } from './connection'

export function setContext(uri: string, data: unknown): void {
  const db = getDb()
  db.prepare(`
    INSERT OR REPLACE INTO context_store (uri, data, updated_at)
    VALUES (?, ?, datetime('now'))
  `).run(uri, JSON.stringify(data))
}

export function getContext(uri: string): unknown | undefined {
  const db = getDb()
  const row = db.prepare('SELECT data FROM context_store WHERE uri = ?').get(uri) as { data: string } | undefined
  return row ? JSON.parse(row.data) : undefined
}

export function getAllContext(): Record<string, unknown> {
  const db = getDb()
  const rows = db.prepare('SELECT uri, data FROM context_store').all() as { uri: string; data: string }[]
  return Object.fromEntries(rows.map(r => [r.uri, JSON.parse(r.data)]))
}
