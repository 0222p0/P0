import type { Message } from './types'
import type { ClaudeAPIAdapter } from './adapters/claude-api'
import { ORCHESTRATOR_SYSTEM_PROMPT } from './prompts'
import { DEV_TOOL_DEFS } from './tools'
import { runOrchestratorLoop, type OrchestratorCallbacks } from './runner'

export interface Orchestrator {
  readonly id: string
  readonly name: string
  isRunning: boolean
  runTask(userInput: string, callbacks: OrchestratorCallbacks): Promise<void>
  clearHistory(): void
  getHistory(): Message[]
}

export function makeOrchestrator(adapter: ClaudeAPIAdapter): Orchestrator {
  const history: Message[] = []
  let running = false

  return {
    get id() { return adapter.id },
    get name() { return adapter.name },
    get isRunning() { return running },

    async runTask(userInput: string, callbacks: OrchestratorCallbacks) {
      if (running) {
        callbacks.onError('Orchestrator is already running a task')
        return
      }

      running = true

      // Add user message to history
      history.push({ role: 'user', content: userInput })

      // Work with a copy of history so partial runs don't corrupt state on error
      const workingHistory = [...history]

      try {
        await runOrchestratorLoop({
          adapter,
          systemPrompt: ORCHESTRATOR_SYSTEM_PROMPT,
          tools: DEV_TOOL_DEFS,
          messages: workingHistory,
          callbacks: {
            ...callbacks,
            onDone: () => {
              // Merge successful run back into history
              history.length = 0
              history.push(...workingHistory)
              running = false
              callbacks.onDone()
            },
            onError: (msg) => {
              running = false
              callbacks.onError(msg)
            }
          }
        })
      } catch (err: unknown) {
        running = false
        const message = err instanceof Error ? err.message : String(err)
        callbacks.onError(message)
      }
    },

    clearHistory() {
      history.length = 0
    },

    getHistory() {
      return [...history]
    }
  }
}
