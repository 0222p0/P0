/**
 * playwright/connection.ts
 * Manages Playwright CDP connection to the Electron app's BrowserWindow.
 * Single responsibility: connection lifecycle only.
 */

import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'

let _browser: Browser | null = null
let _context: BrowserContext | null = null
let _page: Page | null = null

export function getPage(): Page | null {
  return _page
}

export function getBrowser(): Browser | null {
  return _browser
}

/**
 * Connect to the Electron app via CDP on the given debug port.
 * Call this after the Electron main window has loaded.
 */
export async function connectPlaywright(opts: { debugPort: number }): Promise<void> {
  try {
    _browser = await chromium.connectOverCDP(`http://localhost:${opts.debugPort}`)
    const contexts = _browser.contexts()
    _context = contexts[0] ?? await _browser.newContext()
    const pages = _context.pages()
    _page = pages[0] ?? await _context.newPage()
    console.log('[playwright] Connected via CDP on port', opts.debugPort)
  } catch (err) {
    console.warn('[playwright] CDP connection failed (will retry on first use):', err)
  }
}

/**
 * Navigate the connected page to a URL (for web_app control).
 */
export async function connectToApp(url: string): Promise<void> {
  if (!_page) throw new Error('Playwright not connected')
  await _page.goto(url)
}

export async function disconnectPlaywright(): Promise<void> {
  await _browser?.close()
  _browser = null
  _context = null
  _page = null
}
