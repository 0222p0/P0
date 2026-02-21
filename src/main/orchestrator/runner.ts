import Anthropic from '@anthropic-ai/sdk'
import type { Message, ToolDef } from './types'
import type { ClaudeAPIAdapter } from './adapters/claude-api'
import { executeTool } from './tools'

export interface OrchestratorCallbacks {
  onText: (chunk: string) => void
  onToolStart: (name: string, args: Record<string, unknown>) => void
  onToolResult: (name: string, result: string, isError: boolean) => void
  onDone: () => void
  onError: (message: string) => void
}

/**
 * Agentic loop: stream LLM response, execute tool calls, loop until end_turn.
 * Uses the Anthropic streaming API directly to intercept both text and tool_use
 * events in a single pass.
 */
export async function runOrchestratorLoop(options: {
  adapter: ClaudeAPIAdapter
  systemPrompt: string
  tools: ToolDef[]
  messages: Message[]
  callbacks: OrchestratorCallbacks
}): Promise<void> {
  const { adapter, systemPrompt, tools, messages, callbacks } = options

  let loopCount = 0
  const MAX_LOOPS = 20  // Safety limit

  while (loopCount < MAX_LOOPS) {
    loopCount++

    // Pending tool calls collected during this stream
    const pendingToolCalls: Array<{
      id: string
      name: string
      argsAccumulator: string
    }> = []

    let currentToolIndex = -1
    let assistantTextAccumulator = ''
    let stopReason: string | null = null

    try {
      const stream = adapter.createStream(messages, tools, systemPrompt)

      for await (const event of stream) {
        switch (event.type) {
          case 'content_block_start':
            if (event.content_block.type === 'tool_use') {
              currentToolIndex = pendingToolCalls.length
              pendingToolCalls.push({
                id: event.content_block.id,
                name: event.content_block.name,
                argsAccumulator: ''
              })
            }
            break

          case 'content_block_delta':
            if (event.delta.type === 'text_delta') {
              assistantTextAccumulator += event.delta.text
              callbacks.onText(event.delta.text)
            } else if (event.delta.type === 'input_json_delta' && currentToolIndex >= 0) {
              pendingToolCalls[currentToolIndex].argsAccumulator += event.delta.partial_json
            }
            break

          case 'content_block_stop':
            currentToolIndex = -1
            break

          case 'message_delta':
            if (event.delta.stop_reason) {
              stopReason = event.delta.stop_reason
            }
            break
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      callbacks.onError(message)
      return
    }

    // Push assistant message to history
    if (assistantTextAccumulator || pendingToolCalls.length > 0) {
      // Build assistant content blocks for Anthropic format
      const contentBlocks: Anthropic.ContentBlock[] = []
      if (assistantTextAccumulator) {
        contentBlocks.push({ type: 'text', text: assistantTextAccumulator })
      }
      for (const tc of pendingToolCalls) {
        let parsedArgs: Record<string, unknown> = {}
        try { parsedArgs = JSON.parse(tc.argsAccumulator || '{}') } catch { /* empty args */ }
        contentBlocks.push({ type: 'tool_use', id: tc.id, name: tc.name, input: parsedArgs })
      }

      messages.push({
        role: 'assistant',
        content: JSON.stringify(contentBlocks)
      })
    }

    // If no tool calls or stop reason is end_turn, we're done
    if (stopReason !== 'tool_use' || pendingToolCalls.length === 0) {
      callbacks.onDone()
      return
    }

    // Execute all tool calls and add results to messages
    for (const tc of pendingToolCalls) {
      let parsedArgs: Record<string, unknown> = {}
      try { parsedArgs = JSON.parse(tc.argsAccumulator || '{}') } catch { /* empty args */ }

      callbacks.onToolStart(tc.name, parsedArgs)

      const { content, isError } = await executeTool(tc.name, parsedArgs)
      callbacks.onToolResult(tc.name, content, isError ?? false)

      // Push tool result as user message (tool_result format)
      messages.push({
        role: 'tool',
        content,
        toolCallId: tc.id,
        toolName: tc.name
      })
    }

    // Continue the loop — LLM will respond with tool results in context
  }

  callbacks.onError(`达到最大循环次数限制 (${MAX_LOOPS})`)
}
