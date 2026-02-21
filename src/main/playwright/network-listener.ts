/**
 * playwright/network-listener.ts
 * Listens to network requests/responses and stores them in memory.
 * Single responsibility: network log capture only.
 */

import type { Page } from 'playwright'
import { randomUUID } from 'crypto'
import { getPage } from './connection'

export interface NetworkLogEntry {
  id: string
  url: string
  method: string
  status?: number
  requestBody?: string
  responseBody?: string
  duration?: number
  error?: string
  timestamp: number
}

const _logs: NetworkLogEntry[] = []
const MAX_LOGS = 200
const _pendingRequests = new Map<string, { startTime: number; entry: NetworkLogEntry }>()
let _started = false

export function startNetworkListener(page?: Page): void {
  const targetPage = page || getPage()
  if (!targetPage) {
    console.warn('[playwright/network-listener] No page available')
    return
  }
  if (_started) return

  targetPage.on('request', (req) => {
    const id = randomUUID()
    const entry: NetworkLogEntry = {
      id,
      url: req.url(),
      method: req.method(),
      requestBody: req.postData() ?? undefined,
      timestamp: Date.now()
    }
    _pendingRequests.set(req.url() + req.method(), { startTime: Date.now(), entry })
    _logs.push(entry)
    if (_logs.length > MAX_LOGS) _logs.shift()
  })

  targetPage.on('response', async (res) => {
    const key = res.url() + res.request().method()
    const pending = _pendingRequests.get(key)
    if (pending) {
      pending.entry.status = res.status()
      pending.entry.duration = Date.now() - pending.startTime
      _pendingRequests.delete(key)
      try {
        const ct = res.headers()['content-type'] ?? ''
        if (ct.includes('json') || ct.includes('text')) {
          pending.entry.responseBody = await res.text().catch(() => undefined)
        }
      } catch { /* ignore body read errors */ }
    }
  })

  targetPage.on('requestfailed', (req) => {
    const key = req.url() + req.method()
    const pending = _pendingRequests.get(key)
    if (pending) {
      pending.entry.error = req.failure()?.errorText
      pending.entry.duration = Date.now() - pending.startTime
      _pendingRequests.delete(key)
    }
  })

  _started = true
  console.log('[playwright/network-listener] Started')
}

export function getNetworkLogs(limit = 50): NetworkLogEntry[] {
  return _logs.slice(-limit)
}

export function clearNetworkLogs(): void {
  _logs.length = 0
  _pendingRequests.clear()
}
