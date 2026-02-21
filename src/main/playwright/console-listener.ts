/**
 * playwright/console-listener.ts
 * Listens to browser console events and stores them in memory.
 * Single responsibility: console log capture only.
 */

import type { Page } from 'playwright'
import { randomUUID } from 'crypto'
import { getPage } from './connection'

export interface ConsoleLogEntry {
  id: string
  level: string
  message: string
  timestamp: number
}

const _logs: ConsoleLogEntry[] = []
const MAX_LOGS = 500
let _started = false

export function startConsoleListener(page?: Page): void {
  const targetPage = page || getPage()
  if (!targetPage) {
    console.warn('[playwright/console-listener] No page available')
    return
  }
  if (_started) return

  targetPage.on('console', (msg) => {
    _logs.push({
      id: randomUUID(),
      level: msg.type(),
      message: msg.text(),
      timestamp: Date.now()
    })
    if (_logs.length > MAX_LOGS) _logs.shift()
  })

  targetPage.on('pageerror', (err) => {
    _logs.push({
      id: randomUUID(),
      level: 'error',
      message: err.message,
      timestamp: Date.now()
    })
    if (_logs.length > MAX_LOGS) _logs.shift()
  })

  _started = true
  console.log('[playwright/console-listener] Started')
}

export function getConsoleLogs(limit = 50): ConsoleLogEntry[] {
  return _logs.slice(-limit)
}

export function clearConsoleLogs(): void {
  _logs.length = 0
}
