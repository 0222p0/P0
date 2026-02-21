/**
 * mcp-server/resources/project.ts
 * MCP Resources: project://context, project://tasks
 */

import { getDb } from '../../database/connection'

export async function getProjectContextResource(): Promise<string> {
  try {
    const db = getDb()
    const row = db.prepare("SELECT data FROM context_store WHERE uri = 'project://context'").get() as { data: string } | undefined
    return row?.data ?? '(no project context set)'
  } catch {
    return '(database not ready)'
  }
}

export async function getTasksResource(): Promise<string> {
  try {
    const db = getDb()
    const tasks = db.prepare('SELECT * FROM tasks ORDER BY priority DESC, created_at ASC').all()
    return JSON.stringify(tasks, null, 2)
  } catch {
    return '[]'
  }
}
