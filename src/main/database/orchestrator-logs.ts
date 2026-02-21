import { randomUUID } from 'crypto'
import { getDb } from './connection'

export interface OrchestratorLogEntry {
  id?: string
  action: string
  reasoning?: string | null
  result?: string | null
  timestamp: number
}

export function insertOrchestratorLog(entry: Omit<OrchestratorLogEntry, 'id'>): void {
  getDb().prepare(`
    INSERT INTO orchestrator_logs (id, action, reasoning, result, timestamp)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    randomUUID(),
    entry.action,
    entry.reasoning ?? null,
    entry.result ?? null,
    entry.timestamp
  )
}

export function getOrchestratorLogs(limit = 100): OrchestratorLogEntry[] {
  return getDb().prepare(`
    SELECT * FROM orchestrator_logs ORDER BY timestamp DESC LIMIT ?
  `).all(limit) as OrchestratorLogEntry[]
}
