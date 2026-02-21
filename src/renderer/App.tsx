import { useEffect, useState } from 'react'
import { ChatPanel } from './components/chat/ChatPanel'
import { AgentTerminal } from './components/terminal/AgentTerminal'
import { useOrchestrator } from './hooks/useOrchestrator'

interface TerminalLaunchConfig {
  command: string
  args: string[]
  cwd: string
  env?: Record<string, string>
  name?: string
}

interface ViDevConfig {
  orchestrator: {
    active: string
    adapters: Record<string, { name: string; type: string; model?: string }>
  }
  workers: { maxConcurrent: number }
  mcp: { port: number }
}

declare global {
  interface Window {
    videv: {
      config: { get: () => Promise<ViDevConfig> }
      spec: {
        read: (m: string) => Promise<string | null>
        readAll: () => Promise<Record<string, string>>
        list: () => Promise<string[]>
        write: (m: string, content: string) => Promise<void>
      }
      orchestrator: {
        send: (text: string) => Promise<{ ok: boolean }>
        status: () => Promise<{ isRunning: boolean; name: string }>
        clear: () => Promise<{ ok: boolean }>
        onEvent: (cb: (event: unknown) => void) => () => void
      }
      terminal: {
        getLaunchConfigs: () => Promise<{ configs: TerminalLaunchConfig[]; defaultIndex: number }>
        saveLaunchConfig: (config: TerminalLaunchConfig) => Promise<{ ok: boolean; error?: string; index?: number }>
        updateLaunchConfig: (index: number, config: TerminalLaunchConfig) => Promise<{ ok: boolean; error?: string }>
        deleteLaunchConfig: (index: number) => Promise<{ ok: boolean; error?: string }>
        setDefaultLaunchConfig: (index: number) => Promise<{ ok: boolean; error?: string }>
        getCurrentConfig: () => Promise<TerminalLaunchConfig | null>
        create: (cols: number, rows: number, config?: Partial<TerminalLaunchConfig>) => Promise<{ ok: boolean; error?: string; config?: TerminalLaunchConfig }>
        restart: (config?: Partial<TerminalLaunchConfig>) => Promise<{ ok: boolean; error?: string; config?: TerminalLaunchConfig }>
        input: (data: string) => void
        resize: (cols: number, rows: number) => Promise<{ ok: boolean }>
        kill: () => Promise<{ ok: boolean }>
        onData: (cb: (data: string) => void) => () => void
      }
    }
  }
}

type TabId = 'terminal' | 'chat'

export default function App() {
  const [config, setConfig] = useState<ViDevConfig | null>(null)
  const [activeTab, setActiveTab] = useState<TabId>('chat')
  const { messages, isRunning, send, clear } = useOrchestrator()

  useEffect(() => {
    window.videv.config.get().then(setConfig).catch(console.error)
  }, [])

  const activeAdapterId = config?.orchestrator.active ?? ''
  const activeAdapter = config?.orchestrator.adapters[activeAdapterId]
  const orchestratorName = activeAdapter?.name ?? activeAdapterId ?? 'Loading…'

  return (
    <div className="app">
      {/* Title bar */}
      <div className="titlebar">
        <span className="titlebar-title">ViDev</span>
        <span className="titlebar-badge">Phase 2</span>
        <div className="titlebar-spacer" />
        {isRunning && <span className="titlebar-running">⟳ 处理中</span>}
        <span className="titlebar-status">
          {orchestratorName}
        </span>
      </div>

      <div className="main-layout">
        {/* Sidebar */}
        <div className="sidebar">
          <div className="sidebar-section">
            <div className="sidebar-label">指挥家</div>
            <div className={`sidebar-item ${isRunning ? 'active' : ''}`}>
              <span className={`dot ${isRunning ? '' : 'idle'}`} />
              <span className="sidebar-item-text">{orchestratorName}</span>
            </div>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-label">对话</div>
            <div className="sidebar-item">
              <span className="sidebar-count">{messages.length}</span> 条消息
            </div>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-label">配置</div>
            <div className="sidebar-item">MCP :  {config?.mcp.port ?? '—'}</div>
            <div className="sidebar-item">Workers: {config?.workers.maxConcurrent ?? '—'}</div>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-label">视图</div>
            <button
              className={`sidebar-item sidebar-btn ${activeTab === 'chat' ? 'active' : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              💬 对话
            </button>
            <button
              className={`sidebar-item sidebar-btn ${activeTab === 'terminal' ? 'active' : ''}`}
              onClick={() => setActiveTab('terminal')}
            >
              🖥 Terminal
            </button>
          </div>
        </div>

        {/* Content — Chat panel always rendered, terminal toggled */}
        <div className="content-area">
          <div className={`panel-view ${activeTab === 'chat' ? 'panel-active' : 'panel-hidden'}`}>
            <ChatPanel
              messages={messages}
              isRunning={isRunning}
              onSend={send}
              onClear={clear}
            />
          </div>
          <div className={`panel-view ${activeTab === 'terminal' ? 'panel-active' : 'panel-hidden'}`}>
            <AgentTerminal isActive={activeTab === 'terminal'} />
          </div>
        </div>
      </div>
    </div>
  )
}
