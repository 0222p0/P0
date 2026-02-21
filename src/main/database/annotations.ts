import { randomUUID } from 'crypto'
import { getDb } from './connection'

export interface AnnotationEntry {
  id?: string
  session_id: string
  image_data?: string | null
  annotation_json: string  // Excalidraw JSON
  user_comment?: string | null
  created_at: string
}

export function insertAnnotation(entry: Omit<AnnotationEntry, 'id'>): string {
  const db = getDb()
  const id = randomUUID()
  db.prepare(`
    INSERT INTO annotations (id, session_id, image_data, annotation_json, user_comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, entry.session_id, entry.image_data ?? null, entry.annotation_json, entry.user_comment ?? null, entry.created_at)
  return id
}

export function getAnnotations(sessionId: string): AnnotationEntry[] {
  return getDb().prepare(`
    SELECT * FROM annotations WHERE session_id = ? ORDER BY created_at DESC
  `).all(sessionId) as AnnotationEntry[]
}
