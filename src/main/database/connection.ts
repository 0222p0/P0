import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'
import fs from 'fs'
import { initSchema } from './schema'

let _db: Database.Database | null = null

export function initDatabase(): Database.Database {
  const userDataPath = app.getPath('userData')
  fs.mkdirSync(userDataPath, { recursive: true })

  const dbPath = path.join(userDataPath, 'videv.db')
  _db = new Database(dbPath)

  // Enable WAL mode for better concurrent read performance
  _db.pragma('journal_mode = WAL')
  _db.pragma('foreign_keys = ON')

  initSchema(_db)

  console.log('[database] Initialized at', dbPath)
  return _db
}

export function getDb(): Database.Database {
  if (!_db) {
    throw new Error('Database not initialized. Call initDatabase() first.')
  }
  return _db
}

// Convenience export — modules can import `db` directly after initDatabase() is called
export { getDb as db }
