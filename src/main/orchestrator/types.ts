// Orchestrator types — implemented in Phase 2

export interface Message {
  role: 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string
  toolName?: string
}

export interface ToolCall {
  id: string
  name: string
  args: Record<string, unknown>
}

export interface ToolDef {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export interface LLMResponse {
  type: 'text' | 'tool_calls' | 'error'
  text?: string
  toolCalls?: ToolCall[]
  error?: string
}

export interface OrchestratorAdapter {
  readonly id: string
  readonly name: string

  connect(): Promise<void>
  disconnect(): Promise<void>
  isReady(): boolean

  call(messages: Message[], tools: ToolDef[]): Promise<LLMResponse>
  stream(messages: Message[], tools: ToolDef[]): AsyncIterable<string>

  baseSystemPrompt?: string
}
