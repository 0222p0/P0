/**
 * mcp-server/resources/subscription.ts
 * Resource subscription manager. Notifies listeners when a resource updates.
 */

type UpdateHandler = (uri: string) => void

const _handlers: UpdateHandler[] = []

export function onResourceUpdate(handler: UpdateHandler): () => void {
  _handlers.push(handler)
  return () => {
    const idx = _handlers.indexOf(handler)
    if (idx !== -1) _handlers.splice(idx, 1)
  }
}

export function triggerResourceUpdate(uri: string): void {
  for (const h of _handlers) {
    try { h(uri) } catch { /* ignore */ }
  }
}
