import { randomUUID } from 'crypto'
import { getDb } from './connection'

export interface NetworkLogEntry {
  id?: string
  url: string
  method: string
  request_headers?: string
  request_body?: string
  status?: number
  response_headers?: string
  response_body?: string
  duration_ms?: number
  error?: string
  timestamp: number
}

export function insertNetworkLog(entry: Omit<NetworkLogEntry, 'id'>): void {
  const db = getDb()
  db.prepare(`
    INSERT INTO network_logs
      (id, url, method, request_headers, request_body, status, response_headers, response_body, duration_ms, error, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomUUID(),
    entry.url,
    entry.method,
    entry.request_headers ?? null,
    entry.request_body ?? null,
    entry.status ?? null,
    entry.response_headers ?? null,
    entry.response_body ?? null,
    entry.duration_ms ?? null,
    entry.error ?? null,
    entry.timestamp
  )
}

export function getNetworkLogs(limit = 100): NetworkLogEntry[] {
  const db = getDb()
  return db.prepare(`
    SELECT * FROM network_logs ORDER BY timestamp DESC LIMIT ?
  `).all(limit) as NetworkLogEntry[]
}

export function clearNetworkLogs(): void {
  getDb().prepare('DELETE FROM network_logs').run()
}
