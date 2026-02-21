import { useState } from 'react'
import type { ToolCallRecord } from '../../hooks/useOrchestrator'

const TOOL_ICONS: Record<string, string> = {
  read_file:        '📄',
  write_file:       '✏️',
  create_directory: '📁',
  list_directory:   '📂',
  run_command:      '⚡',
  search_code:      '🔍',
  read_spec:        '📋',
}

interface Props {
  toolCall: ToolCallRecord
}

export function ToolCallBlock({ toolCall }: Props) {
  const [expanded, setExpanded] = useState(false)
  const icon = TOOL_ICONS[toolCall.name] ?? '🔧'
  const hasResult = toolCall.result !== undefined
  const isPending = !hasResult
  const isError = toolCall.isError

  // Build a short summary line from args
  const argSummary = Object.entries(toolCall.args)
    .map(([k, v]) => {
      const val = typeof v === 'string' && v.length > 40 ? v.slice(0, 40) + '…' : String(v)
      return `${k}: ${val}`
    })
    .join(', ')

  return (
    <div className={`tool-call-block ${isError ? 'tool-call-error' : ''} ${isPending ? 'tool-call-pending' : ''}`}>
      <button
        className="tool-call-header"
        onClick={() => setExpanded(e => !e)}
      >
        <span className="tool-icon">{icon}</span>
        <span className="tool-name">{toolCall.name}</span>
        <span className="tool-args-summary">{argSummary}</span>
        {isPending && <span className="tool-spinner">⟳</span>}
        {hasResult && !isError && <span className="tool-ok">✓</span>}
        {isError && <span className="tool-err">✗</span>}
        <span className="tool-expand">{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div className="tool-call-body">
          <div className="tool-section-label">输入</div>
          <pre className="tool-code">{JSON.stringify(toolCall.args, null, 2)}</pre>
          {hasResult && (
            <>
              <div className={`tool-section-label ${isError ? 'label-error' : ''}`}>
                {isError ? '错误' : '输出'}
              </div>
              <pre className={`tool-code tool-result ${isError ? 'tool-result-error' : ''}`}>
                {toolCall.result}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  )
}
