import { getDb } from './connection'

export interface TaskEntry {
  id: string
  title: string
  description?: string | null
  worker_role?: string | null
  worker_id?: string | null
  depends_on: string  // JSON array of task IDs
  status: 'pending' | 'pending-ready' | 'running' | 'done' | 'error'
  result_summary?: string | null
  priority: number
  created_at: string
  updated_at: string
}

export interface CreateTaskInput {
  id: string
  title: string
  description?: string
  workerRole?: string
  dependsOn?: string[]
  priority?: number
}

export function insertTasks(tasks: CreateTaskInput[]): void {
  const db = getDb()
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO tasks
      (id, title, description, worker_role, depends_on, status, priority, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, datetime('now'), datetime('now'))
  `)
  const insertMany = db.transaction((items: CreateTaskInput[]) => {
    for (const task of items) {
      stmt.run(
        task.id,
        task.title,
        task.description ?? null,
        task.workerRole ?? null,
        JSON.stringify(task.dependsOn ?? []),
        task.priority ?? 0
      )
    }
  })
  insertMany(tasks)
}

export function getTask(id: string): TaskEntry | undefined {
  return getDb().prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskEntry | undefined
}

export function getAllTasks(): TaskEntry[] {
  return getDb().prepare('SELECT * FROM tasks ORDER BY priority DESC, created_at ASC').all() as TaskEntry[]
}

export function updateTaskStatus(
  id: string,
  status: TaskEntry['status'],
  workerId?: string
): void {
  const db = getDb()
  if (workerId !== undefined) {
    db.prepare(`
      UPDATE tasks SET status = ?, worker_id = ?, updated_at = datetime('now') WHERE id = ?
    `).run(status, workerId, id)
  } else {
    db.prepare(`
      UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ?
    `).run(status, id)
  }
}

export function markTaskDone(id: string, resultSummary?: string): void {
  const db = getDb()
  db.prepare(`
    UPDATE tasks SET status = 'done', result_summary = ?, updated_at = datetime('now') WHERE id = ?
  `).run(resultSummary ?? null, id)

  // Unlock downstream tasks whose dependencies are all done
  const allTasks = getAllTasks()
  const doneTasks = new Set(allTasks.filter(t => t.status === 'done').map(t => t.id))

  for (const task of allTasks) {
    if (task.status !== 'pending') continue
    const deps: string[] = JSON.parse(task.depends_on)
    if (deps.every(depId => doneTasks.has(depId))) {
      db.prepare(`UPDATE tasks SET status = 'pending-ready', updated_at = datetime('now') WHERE id = ?`).run(task.id)
    }
  }
}

export function clearAllTasks(): void {
  getDb().prepare('DELETE FROM tasks').run()
}
