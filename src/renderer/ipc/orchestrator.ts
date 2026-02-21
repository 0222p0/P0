export type OrchestratorEvent =
  | { type: 'text';        text: string }
  | { type: 'tool_start';  name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; name: string; result: string; isError: boolean }
  | { type: 'done' }
  | { type: 'error';       message: string }

export function sendMessage(text: string): Promise<{ ok: boolean }> {
  return window.videv.orchestrator.send(text)
}

export function getStatus(): Promise<{ isRunning: boolean; name: string }> {
  return window.videv.orchestrator.status()
}

export function clearHistory(): Promise<{ ok: boolean }> {
  return window.videv.orchestrator.clear()
}

export function onEvent(cb: (event: OrchestratorEvent) => void): () => void {
  return window.videv.orchestrator.onEvent(cb)
}
