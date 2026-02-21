import { randomUUID } from 'crypto'
import { getDb } from './connection'

export interface ConsoleLogEntry {
  id?: string
  level: 'log' | 'info' | 'warn' | 'error' | 'debug'
  message: string
  source?: string
  line?: number
  stack?: string
  timestamp: number
  target: 'web_app' | 'videv_ui'
}

export function insertConsoleLog(entry: Omit<ConsoleLogEntry, 'id'>): void {
  const db = getDb()
  db.prepare(`
    INSERT INTO console_logs (id, level, message, source, line, stack, timestamp, target)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomUUID(),
    entry.level,
    entry.message,
    entry.source ?? null,
    entry.line ?? null,
    entry.stack ?? null,
    entry.timestamp,
    entry.target
  )
}

export function getConsoleLogs(limit = 200, target?: string): ConsoleLogEntry[] {
  const db = getDb()
  if (target) {
    return db.prepare(`
      SELECT * FROM console_logs WHERE target = ? ORDER BY timestamp DESC LIMIT ?
    `).all(target, limit) as ConsoleLogEntry[]
  }
  return db.prepare(`
    SELECT * FROM console_logs ORDER BY timestamp DESC LIMIT ?
  `).all(limit) as ConsoleLogEntry[]
}

export function clearConsoleLogs(target?: string): void {
  const db = getDb()
  if (target) {
    db.prepare('DELETE FROM console_logs WHERE target = ?').run(target)
  } else {
    db.prepare('DELETE FROM console_logs').run()
  }
}
