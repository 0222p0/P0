import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ChatMessage } from '../../hooks/useOrchestrator'
import { ToolCallBlock } from './ToolCallBlock'

interface Props {
  messages: ChatMessage[]
  isRunning: boolean
  onSend: (text: string) => void
  onClear: () => void
}

export function ChatPanel({ messages, isRunning, onSend, onClear }: Props) {
  const [input, setInput] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll to bottom on new content
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  function handleSend() {
    const text = input.trim()
    if (!text || isRunning) return
    setInput('')
    onSend(text)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="chat-panel">
      {/* Message list */}
      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-empty">
            <div className="chat-empty-icon">🤖</div>
            <div className="chat-empty-title">ViDev 指挥家已就绪</div>
            <div className="chat-empty-hint">
              我是 ViDev 的 AI 开发者。你可以让我开发 ViDev 的各个模块，<br />
              我会自动读取规格、编写代码、运行验证。
            </div>
            <div className="chat-suggestions">
              {[
                '列出项目的目录结构',
                '读取 videv-spec-v4.md 的 Phase 2 内容',
                '帮我实现 Phase 2 的 Orchestrator 模块',
                '运行 npm run build 检查编译',
              ].map(s => (
                <button key={s} className="suggestion-chip" onClick={() => onSend(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg => (
          <div key={msg.id} className={`message message-${msg.role}`}>
            <div className="message-avatar">
              {msg.role === 'user' ? '👤' : '🤖'}
            </div>
            <div className="message-body">
              {/* Tool calls */}
              {msg.toolCalls.map((tc, i) => (
                <ToolCallBlock key={i} toolCall={tc} />
              ))}
              {/* Text content */}
              {msg.content && (
                <div className="message-text">
                  <MessageContent content={msg.content} />
                  {msg.isStreaming && <span className="cursor-blink">▊</span>}
                </div>
              )}
              {msg.isStreaming && !msg.content && msg.toolCalls.length === 0 && (
                <div className="message-thinking">思考中…</div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <div className="chat-input-row">
        <textarea
          ref={textareaRef}
          className="chat-input"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isRunning ? '正在处理…' : '输入指令，Enter 发送，Shift+Enter 换行'}
          disabled={isRunning}
          rows={2}
        />
        <div className="chat-input-actions">
          <button
            className="btn-send"
            onClick={handleSend}
            disabled={isRunning || !input.trim()}
          >
            {isRunning ? '⟳' : '发送'}
          </button>
          <button className="btn-clear" onClick={onClear} title="清空对话">
            🗑
          </button>
        </div>
      </div>
    </div>
  )
}

// Simple markdown-like renderer for code blocks
function MessageContent({ content }: { content: string }) {
  // Split on code blocks
  const parts = content.split(/(```[\s\S]*?```)/g)
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('```')) {
          const lines = part.slice(3).split('\n')
          const lang = lines[0].trim()
          const code = lines.slice(1, -1).join('\n')
          return (
            <pre key={i} className="msg-code-block">
              {lang && <div className="msg-code-lang">{lang}</div>}
              <code>{code}</code>
            </pre>
          )
        }
        // Inline code: `...`
        const inlineParts = part.split(/(`[^`]+`)/g)
        return (
          <span key={i}>
            {inlineParts.map((ip, j) =>
              ip.startsWith('`') && ip.endsWith('`')
                ? <code key={j} className="msg-inline-code">{ip.slice(1, -1)}</code>
                : ip
            )}
          </span>
        )
      })}
    </>
  )
}
