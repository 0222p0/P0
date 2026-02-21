import { randomUUID } from 'crypto'
import { getDb } from './connection'

export interface SnapshotEntry {
  id?: string
  target: 'web_app' | 'videv_ui'
  phase: 'before' | 'after'
  image_data: string  // base64 PNG
  description?: string
  created_at: string
}

export function insertSnapshot(entry: Omit<SnapshotEntry, 'id'>): string {
  const db = getDb()
  const id = randomUUID()
  db.prepare(`
    INSERT INTO snapshots (id, target, phase, image_data, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, entry.target, entry.phase, entry.image_data, entry.description ?? null, entry.created_at)
  return id
}

export function getSnapshots(target: string, phase?: string): SnapshotEntry[] {
  const db = getDb()
  if (phase) {
    return db.prepare(`
      SELECT * FROM snapshots WHERE target = ? AND phase = ? ORDER BY created_at DESC
    `).all(target, phase) as SnapshotEntry[]
  }
  return db.prepare(`
    SELECT * FROM snapshots WHERE target = ? ORDER BY created_at DESC
  `).all(target) as SnapshotEntry[]
}

export function getLatestSnapshot(target: string, phase?: string): SnapshotEntry | undefined {
  const db = getDb()
  if (phase) {
    return db.prepare(`
      SELECT * FROM snapshots WHERE target = ? AND phase = ? ORDER BY created_at DESC LIMIT 1
    `).get(target, phase) as SnapshotEntry | undefined
  }
  return db.prepare(`
    SELECT * FROM snapshots WHERE target = ? ORDER BY created_at DESC LIMIT 1
  `).get(target) as SnapshotEntry | undefined
}
