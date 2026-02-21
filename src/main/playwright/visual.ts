/**
 * playwright/visual.ts
 * Screenshot and DOM capture. Single responsibility: visual capture only.
 */

import { getPage } from './connection'

/**
 * Take a screenshot of the current page.
 * Returns a base64-encoded PNG string, or empty string on failure.
 */
export async function screenshot(_target: 'web_app' | 'videv_ui' = 'web_app'): Promise<string> {
  const page = getPage()
  if (!page) {
    console.warn('[playwright/visual] No page connected')
    return ''
  }
  try {
    const buf = await page.screenshot({ type: 'png' })
    return buf.toString('base64')
  } catch (err) {
    console.error('[playwright/visual] Screenshot failed:', err)
    return ''
  }
}

/**
 * Get the outer HTML of the entire page body.
 */
export async function getDom(): Promise<string> {
  const page = getPage()
  if (!page) return '(no page connected)'
  try {
    return await page.evaluate(() => document.body.outerHTML)
  } catch (err) {
    console.error('[playwright/visual] getDom failed:', err)
    return '(error getting DOM)'
  }
}
