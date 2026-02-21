/**
 * playwright/snapshot.ts
 * Before/after screenshot capture and visual diff.
 * Single responsibility: visual diffing only.
 */

import { randomUUID } from 'crypto'
import { screenshot } from './visual'

interface Snapshot {
  id: string
  phase: 'before' | 'after'
  imageBase64: string
  description?: string
  createdAt: string
}

const _snapshots = new Map<string, Snapshot>()
let _lastBeforeId: string | null = null

export async function snapshotBefore(description?: string): Promise<string> {
  const id = randomUUID()
  const imageBase64 = await screenshot()
  _snapshots.set(id, { id, phase: 'before', imageBase64, description, createdAt: new Date().toISOString() })
  _lastBeforeId = id
  return id
}

export async function snapshotAfter(description?: string): Promise<string> {
  const id = randomUUID()
  const imageBase64 = await screenshot()
  _snapshots.set(id, { id, phase: 'after', imageBase64, description, createdAt: new Date().toISOString() })
  return id
}

export function getLastBeforeId(): string | null {
  return _lastBeforeId
}

export function getSnapshot(id: string): Snapshot | undefined {
  return _snapshots.get(id)
}

/**
 * Compute pixel diff between two snapshots.
 * Returns diff percentage and diff image as base64.
 */
export async function getVisualDiff(
  beforeId: string,
  afterId: string
): Promise<{ diffPercent: number; diffImageBase64: string }> {
  const before = _snapshots.get(beforeId)
  const after = _snapshots.get(afterId)

  if (!before || !after) {
    return { diffPercent: 0, diffImageBase64: '' }
  }

  try {
    // Dynamic import to avoid issues if pixelmatch/pngjs not needed
    const { PNG } = await import('pngjs')
    const pixelmatch = (await import('pixelmatch')).default

    const img1 = PNG.sync.read(Buffer.from(before.imageBase64, 'base64'))
    const img2 = PNG.sync.read(Buffer.from(after.imageBase64, 'base64'))

    const { width, height } = img1
    const diff = new PNG({ width, height })

    const numDiff = pixelmatch(img1.data, img2.data, diff.data, width, height, { threshold: 0.1 })
    const diffPercent = (numDiff / (width * height)) * 100
    const diffImageBase64 = PNG.sync.write(diff).toString('base64')

    return { diffPercent, diffImageBase64 }
  } catch (err) {
    console.error('[playwright/snapshot] Visual diff failed:', err)
    return { diffPercent: 0, diffImageBase64: '' }
  }
}
