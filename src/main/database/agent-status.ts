import { getDb } from './connection'

export interface AgentStatusEntry {
  id: string
  role: string
  status: 'idle' | 'running' | 'done' | 'error'
  current_task?: string | null
  last_action?: string | null
  updated_at: string
}

export function upsertAgentStatus(entry: AgentStatusEntry): void {
  const db = getDb()
  db.prepare(`
    INSERT OR REPLACE INTO agent_status (id, role, status, current_task, last_action, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
  `).run(entry.id, entry.role, entry.status, entry.current_task ?? null, entry.last_action ?? null)
}

export function getAgentStatus(id: string): AgentStatusEntry | undefined {
  return getDb().prepare('SELECT * FROM agent_status WHERE id = ?').get(id) as AgentStatusEntry | undefined
}

export function getAllAgentStatuses(): AgentStatusEntry[] {
  return getDb().prepare('SELECT * FROM agent_status ORDER BY updated_at DESC').all() as AgentStatusEntry[]
}

export function deleteAgentStatus(id: string): void {
  getDb().prepare('DELETE FROM agent_status WHERE id = ?').run(id)
}
