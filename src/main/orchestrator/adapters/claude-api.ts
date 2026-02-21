import Anthropic from '@anthropic-ai/sdk'
import type { OrchestratorAdapter, Message, LLMResponse, ToolDef } from '../types'

function toAnthropicMessages(
  messages: Message[]
): Anthropic.MessageParam[] {
  const result: Anthropic.MessageParam[] = []

  for (const msg of messages) {
    if (msg.role === 'user') {
      result.push({ role: 'user', content: msg.content })
    } else if (msg.role === 'assistant') {
      result.push({ role: 'assistant', content: msg.content })
    } else if (msg.role === 'tool') {
      // Tool results go as user messages with tool_result content
      result.push({
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: msg.toolCallId!,
          content: msg.content
        }]
      })
    }
  }
  return result
}

function toAnthropicTools(tools: ToolDef[]): Anthropic.Tool[] {
  return tools.map(t => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema as Anthropic.Tool.InputSchema
  }))
}

export class ClaudeAPIAdapter implements OrchestratorAdapter {
  readonly id: string
  readonly name: string
  readonly client: Anthropic

  constructor(private config: {
    id: string
    model: string
    apiKey: string
    maxTokens?: number
  }) {
    this.id = config.id
    this.name = `Claude (${config.model})`
    this.client = new Anthropic({ apiKey: config.apiKey })
  }

  async connect(): Promise<void> { /* stateless API */ }
  async disconnect(): Promise<void> { }
  isReady(): boolean { return !!this.config.apiKey }

  async call(messages: Message[], tools: ToolDef[]): Promise<LLMResponse> {
    try {
      const response = await this.client.messages.create({
        model: this.config.model,
        max_tokens: this.config.maxTokens ?? 8192,
        tools: toAnthropicTools(tools),
        messages: toAnthropicMessages(messages)
      })

      if (response.stop_reason === 'tool_use') {
        return {
          type: 'tool_calls',
          toolCalls: response.content
            .filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
            .map(b => ({ id: b.id, name: b.name, args: b.input as Record<string, unknown> }))
        }
      }

      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map(b => b.text)
        .join('')
      return { type: 'text', text }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      return { type: 'error', error: message }
    }
  }

  async *stream(messages: Message[], tools: ToolDef[]): AsyncIterable<string> {
    const stream = this.client.messages.stream({
      model: this.config.model,
      max_tokens: this.config.maxTokens ?? 8192,
      tools: toAnthropicTools(tools),
      messages: toAnthropicMessages(messages)
    })

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text
      }
    }
  }

  /**
   * Stream with full tool interception — returns the stream object from Anthropic SDK
   * for use in the runner (which needs to handle tool_use blocks too).
   */
  createStream(
    messages: Message[],
    tools: ToolDef[],
    systemPrompt: string
  ): ReturnType<Anthropic['messages']['stream']> {
    return this.client.messages.stream({
      model: this.config.model,
      max_tokens: this.config.maxTokens ?? 8192,
      system: systemPrompt,
      tools: toAnthropicTools(tools),
      messages: toAnthropicMessages(messages)
    })
  }
}
