/**
 * playwright/interact.ts
 * Browser interaction tools: click, type, press, scroll, hover.
 * Single responsibility: user interaction simulation only.
 */

import { getPage } from './connection'

export async function click(selector: string): Promise<void> {
  const page = getPage()
  if (!page) throw new Error('Playwright not connected')
  await page.click(selector)
}

export async function typeText(selector: string, text: string): Promise<void> {
  const page = getPage()
  if (!page) throw new Error('Playwright not connected')
  await page.fill(selector, text)
}

export async function press(key: string): Promise<void> {
  const page = getPage()
  if (!page) throw new Error('Playwright not connected')
  await page.keyboard.press(key)
}

export async function scroll(
  selector: string,
  direction: 'up' | 'down',
  amount = 300
): Promise<void> {
  const page = getPage()
  if (!page) throw new Error('Playwright not connected')
  const deltaY = direction === 'down' ? amount : -amount
  await page.locator(selector).scrollIntoViewIfNeeded()
  await page.mouse.wheel(0, deltaY)
}

export async function hover(selector: string): Promise<void> {
  const page = getPage()
  if (!page) throw new Error('Playwright not connected')
  await page.hover(selector)
}
