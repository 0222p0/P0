import { useState, useEffect, useCallback, useRef } from 'react'

// ---- ANSI escape code stripper ----
// Removes terminal color/control sequences so chat shows readable text
function stripAnsi(str: string): string {
  return str
    .replace(/\x1B\][\d]*;[^\x07\x1B]*(?:\x07|\x1B\\)/g, '') // OSC sequences (title, hyperlink)
    .replace(/\x1B\[[\d;]*[A-Za-z]/g, '')                     // CSI sequences (colors, cursor)
    .replace(/\x1B[()=>\\\[\]MNOPQRST78]/g, '')               // Two-char escape sequences
    .replace(/\x1B./g, '')                                     // Any remaining ESC + one char
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')        // Other control chars (keep \r\n\t)
}

// ---- Types ----

// ToolCallRecord kept for compatibility with ChatPanel / ToolCallBlock
export interface ToolCallRecord {
  name: string
  args: Record<string, unknown>
  result?: string
  isError?: boolean
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  toolCalls: ToolCallRecord[]  // always [] — kept for API compat
  timestamp: number
  isStreaming?: boolean
}

// ---- Hook ----

export function useOrchestrator() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isRunning, setIsRunning] = useState(false)

  const streamingIdRef = useRef<string | null>(null)
  const idleTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Subscribe to PTY output → pipe into the current assistant message
  useEffect(() => {
    const unsub = window.videv.terminal.onData((raw: string) => {
      const id = streamingIdRef.current
      if (!id) return

      const text = stripAnsi(raw)
        .replace(/\r\n/g, '\n')  // normalize line endings
        .replace(/\r/g, '\n')

      if (!text) return

      setMessages(prev =>
        prev.map(m => m.id === id ? { ...m, content: m.content + text } : m)
      )

      // Reset the idle timer — mark done after 1.5 s of silence
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
      idleTimerRef.current = setTimeout(() => {
        setMessages(prev =>
          prev.map(m => m.id === id ? { ...m, isStreaming: false } : m)
        )
        streamingIdRef.current = null
        setIsRunning(false)
      }, 1500)
    })

    return () => {
      unsub()
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
    }
  }, [])

  const send = useCallback((text: string) => {
    if (isRunning) return

    // Push user bubble
    setMessages(prev => [...prev, {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      toolCalls: [],
      timestamp: Date.now()
    }])

    // Create empty streaming assistant bubble
    const assistantId = crypto.randomUUID()
    streamingIdRef.current = assistantId
    setMessages(prev => [...prev, {
      id: assistantId,
      role: 'assistant',
      content: '',
      toolCalls: [],
      timestamp: Date.now(),
      isStreaming: true
    }])

    setIsRunning(true)

    // Forward text to PTY as if the user typed it in the terminal
    window.videv.terminal.input(text + '\r')
  }, [isRunning])

  const clear = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
    streamingIdRef.current = null
    setIsRunning(false)
    setMessages([])
  }, [])

  return { messages, isRunning, send, clear }
}
