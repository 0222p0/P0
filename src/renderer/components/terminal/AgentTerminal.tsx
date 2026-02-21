import { useEffect, useRef, useState } from 'react'
import { Terminal } from 'xterm'
import { FitAddon } from '@xterm/addon-fit'
import 'xterm/css/xterm.css'

interface TerminalLaunchConfig {
  command: string
  args: string[]
  cwd: string
  env?: Record<string, string>
  name?: string
}

interface Props {
  /** Set to true when this panel is visible so the terminal re-fits on show. */
  isActive: boolean
}

export function AgentTerminal({ isActive }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  // Launch config state
  const [savedConfigs, setSavedConfigs] = useState<TerminalLaunchConfig[]>([])
  const [defaultConfigIndex, setDefaultConfigIndex] = useState(0)
  const [currentConfig, setCurrentConfig] = useState<TerminalLaunchConfig | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showConfigPanel, setShowConfigPanel] = useState(true)

  // Form state
  const [configName, setConfigName] = useState('')
  const [command, setCommand] = useState('claude')
  const [args, setArgs] = useState('--dangerously-skip-permissions')
  const [cwd, setCwd] = useState('')
  const [envVars, setEnvVars] = useState('')
  const [selectedConfigIndex, setSelectedConfigIndex] = useState<number | null>(null)

  // Load saved configs on mount
  useEffect(() => {
    loadConfigs()
  }, [])

  const loadConfigs = async () => {
    try {
      const { configs, defaultIndex } = await window.videv.terminal.getLaunchConfigs()
      setSavedConfigs(configs)
      setDefaultConfigIndex(defaultIndex)

      // Check if there's a currently running config
      const current = await window.videv.terminal.getCurrentConfig()
      if (current) {
        setCurrentConfig(current)
        setIsRunning(true)
        setShowConfigPanel(false)
        // Populate form with current config
        populateForm(current)
      } else if (configs.length > 0 && defaultIndex < configs.length) {
        // Populate form with default config
        populateForm(configs[defaultIndex])
      } else {
        // Set default cwd to HOME directory
        setCwd(process.env.HOME || process.env.USERPROFILE || '~')
      }
    } catch (err) {
      console.error('Failed to load configs:', err)
      setError('无法加载启动配置')
    }
  }

  const populateForm = (config: TerminalLaunchConfig) => {
    setConfigName(config.name || '')
    setCommand(config.command)
    setArgs(config.args.join(' '))
    setCwd(config.cwd)
    setEnvVars(config.env ? Object.entries(config.env).map(([k, v]) => `${k}=${v}`).join('\n') : '')
  }

  // Mount xterm once
  useEffect(() => {
    if (!containerRef.current) return

    const term = new Terminal({
      theme: {
        background: '#0d0d1a',
        foreground: '#e2e8f0',
        cursor: '#a78bfa',
        cursorAccent: '#0d0d1a',
        selectionBackground: '#7c3aed55',
        black: '#1e293b',
        red: '#f87171',
        green: '#4ade80',
        yellow: '#fbbf24',
        blue: '#60a5fa',
        magenta: '#c084fc',
        cyan: '#34d399',
        white: '#e2e8f0',
        brightBlack: '#475569',
        brightRed: '#fb923c',
        brightGreen: '#86efac',
        brightYellow: '#fde68a',
        brightBlue: '#93c5fd',
        brightMagenta: '#d8b4fe',
        brightCyan: '#6ee7b7',
        brightWhite: '#f8fafc'
      },
      fontFamily: "'SF Mono', 'Cascadia Code', 'Fira Code', monospace",
      fontSize: 13,
      lineHeight: 1.4,
      cursorBlink: true,
      cursorStyle: 'block',
      scrollback: 5000,
      allowProposedApi: true
    })

    const fitAddon = new FitAddon()
    term.loadAddon(fitAddon)
    term.open(containerRef.current)
    fitAddon.fit()

    termRef.current = term
    fitRef.current = fitAddon

    // User keystrokes → PTY stdin
    term.onData((data: string) => {
      window.videv.terminal.input(data)
    })

    // PTY stdout → terminal display
    const unsubData = window.videv.terminal.onData((data: string) => {
      term.write(data)
    })

    // Keep PTY resize in sync with the DOM element
    const ro = new ResizeObserver(() => {
      fitAddon.fit()
      window.videv.terminal.resize(term.cols, term.rows)
    })
    ro.observe(containerRef.current)

    return () => {
      unsubData()
      ro.disconnect()
      term.dispose()
    }
  }, [])

  // Build launch config from form
  const buildConfigFromForm = (): TerminalLaunchConfig => {
    const env: Record<string, string> = {}
    envVars.split('\n').forEach((line) => {
      const eq = line.indexOf('=')
      if (eq > 0) {
        env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
      }
    })

    return {
      name: configName || command,
      command: command.trim(),
      args: args.split(/\s+/).filter((a) => a),
      cwd: cwd.trim() || process.cwd(),
      env: Object.keys(env).length > 0 ? env : undefined
    }
  }

  // Start terminal with current form config
  const handleStart = async () => {
    if (!termRef.current) return

    setIsLoading(true)
    setError(null)

    const config = buildConfigFromForm()

    try {
      const result = await window.videv.terminal.create(termRef.current.cols, termRef.current.rows, config)

      if (result.ok) {
        setIsRunning(true)
        setCurrentConfig(result.config || null)
        setShowConfigPanel(false)
      } else {
        setError(result.error || '启动失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '启动失败')
    } finally {
      setIsLoading(false)
    }
  }

  // Restart with current form config
  const handleRestart = async () => {
    setIsLoading(true)
    setError(null)

    const config = buildConfigFromForm()

    try {
      const result = await window.videv.terminal.restart(config)

      if (result.ok) {
        setIsRunning(true)
        setCurrentConfig(result.config || null)
        if (termRef.current) {
          termRef.current.clear()
        }
      } else {
        setError(result.error || '重启失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '重启失败')
    } finally {
      setIsLoading(false)
    }
  }

  // Stop terminal
  const handleStop = async () => {
    await window.videv.terminal.kill()
    setIsRunning(false)
    setCurrentConfig(null)
  }

  // Save current form as new config
  const handleSaveConfig = async () => {
    const config = buildConfigFromForm()
    setError(null)
    try {
      const result = await window.videv.terminal.saveLaunchConfig(config)
      if (result.ok) {
        await loadConfigs()
        setSelectedConfigIndex(result.index ?? null)
      } else {
        setError(result.error || '保存配置失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存配置失败')
    }
  }

  // Update existing config
  const handleUpdateConfig = async () => {
    if (selectedConfigIndex === null) return
    const config = buildConfigFromForm()
    setError(null)
    try {
      const result = await window.videv.terminal.updateLaunchConfig(selectedConfigIndex, config)
      if (result.ok) {
        await loadConfigs()
      } else {
        setError(result.error || '更新配置失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新配置失败')
    }
  }

  // Delete config
  const handleDeleteConfig = async (index: number) => {
    setError(null)
    try {
      const result = await window.videv.terminal.deleteLaunchConfig(index)
      if (result.ok) {
        await loadConfigs()
        if (selectedConfigIndex === index) {
          setSelectedConfigIndex(null)
        }
      } else {
        setError(result.error || '删除配置失败')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除配置失败')
    }
  }

  // Set as default
  const handleSetDefault = async (index: number) => {
    try {
      await window.videv.terminal.setDefaultLaunchConfig(index)
      setDefaultConfigIndex(index)
    } catch (err) {
      setError('设置默认配置失败')
    }
  }

  // Load a saved config into form
  const handleLoadConfig = (index: number) => {
    const config = savedConfigs[index]
    if (config) {
      populateForm(config)
      setSelectedConfigIndex(index)
    }
  }

  // Create new config (clear form)
  const handleNewConfig = () => {
    setConfigName('')
    setCommand('claude')
    setArgs('')
    setCwd('${PROJECT_PATH}')
    setEnvVars('')
    setSelectedConfigIndex(null)
  }

  // Re-fit whenever the panel transitions from hidden → visible
  useEffect(() => {
    if (isActive && fitRef.current && termRef.current) {
      requestAnimationFrame(() => {
        fitRef.current?.fit()
        if (termRef.current) {
          window.videv.terminal.resize(termRef.current.cols, termRef.current.rows)
        }
      })
    }
  }, [isActive])

  return (
    <div className="terminal-wrapper">
      {/* Config Panel */}
      {showConfigPanel && (
        <div className="config-panel">
          <div className="config-panel-header">
            <h3>⚙️ 终端启动配置</h3>
            <button className="btn btn-sm" onClick={() => setShowConfigPanel(false)}>
              收起
            </button>
          </div>

          <div className="config-panel-body">
            {/* Saved Configs List */}
            {savedConfigs.length > 0 && (
              <div className="config-saved-section">
                <label>已保存的配置：</label>
                <div className="config-list">
                  {savedConfigs.map((cfg, idx) => (
                    <div
                      key={idx}
                      className={`config-item ${selectedConfigIndex === idx ? 'selected' : ''} ${
                        defaultConfigIndex === idx ? 'default' : ''
                      }`}
                      onClick={() => handleLoadConfig(idx)}
                    >
                      <span className="config-name">
                        {cfg.name || cfg.command}
                        {defaultConfigIndex === idx && <span className="default-badge">默认</span>}
                      </span>
                      <div className="config-actions">
                        <button
                          className="btn-icon"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSetDefault(idx)
                          }}
                          title="设为默认"
                        >
                          ★
                        </button>
                        <button
                          className="btn-icon btn-danger"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteConfig(idx)
                          }}
                          title="删除"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Config Form */}
            <div className="config-form">
              <div className="form-row">
                <div className="form-group">
                  <label>配置名称</label>
                  <input
                    type="text"
                    value={configName}
                    onChange={(e) => setConfigName(e.target.value)}
                    placeholder="例如：Claude Code 开发模式"
                  />
                </div>
              </div>

              <div className="form-row two-col">
                <div className="form-group">
                  <label>命令 *</label>
                  <input
                    type="text"
                    value={command}
                    onChange={(e) => setCommand(e.target.value)}
                    placeholder="claude"
                  />
                </div>
                <div className="form-group">
                  <label>工作目录</label>
                  <input
                    type="text"
                    value={cwd}
                    onChange={(e) => setCwd(e.target.value)}
                    placeholder="${PROJECT_PATH}"
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>参数（空格分隔）</label>
                  <input
                    type="text"
                    value={args}
                    onChange={(e) => setArgs(e.target.value)}
                    placeholder="--dangerously-skip-permissions"
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>环境变量（每行一个 KEY=VALUE）</label>
                  <textarea
                    value={envVars}
                    onChange={(e) => setEnvVars(e.target.value)}
                    placeholder="ANTHROPIC_API_KEY=sk-xxx&#10;DEBUG=1"
                    rows={3}
                  />
                </div>
              </div>

              {error && <div className="form-error">{error}</div>}

              <div className="form-actions">
                <button className="btn" onClick={handleNewConfig}>
                  新建
                </button>
                {selectedConfigIndex !== null ? (
                  <button className="btn btn-primary" onClick={handleUpdateConfig}>
                    更新配置
                  </button>
                ) : (
                  <button className="btn btn-primary" onClick={handleSaveConfig}>
                    保存配置
                  </button>
                )}
                <button
                  className="btn btn-success"
                  onClick={handleStart}
                  disabled={!command.trim() || isLoading}
                >
                  {isLoading ? '启动中...' : '▶ 启动终端'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Running Status Bar */}
      {isRunning && !showConfigPanel && (
        <div className="terminal-status-bar">
          <div className="status-info">
            <span className="status-indicator running">●</span>
            <span className="status-text">{currentConfig?.name || currentConfig?.command || 'Agent'} 运行中</span>
            <span className="status-detail">
              {currentConfig?.command} {currentConfig?.args?.join(' ')}
            </span>
          </div>
          <div className="status-actions">
            <button className="btn btn-sm" onClick={() => setShowConfigPanel(true)}>
              显示配置
            </button>
            <button className="btn btn-sm btn-primary" onClick={handleRestart} disabled={isLoading}>
              {isLoading ? '重启中...' : '↻ 重启'}
            </button>
            <button className="btn btn-sm btn-danger" onClick={handleStop}>
              ⏹ 停止
            </button>
          </div>
        </div>
      )}

      {/* Not running - show config button */}
      {!isRunning && !showConfigPanel && (
        <div className="terminal-status-bar">
          <div className="status-info">
            <span className="status-indicator stopped">○</span>
            <span className="status-text">终端未启动</span>
          </div>
          <div className="status-actions">
            <button className="btn btn-sm" onClick={() => setShowConfigPanel(true)}>
              配置
            </button>
            <button className="btn btn-sm btn-success" onClick={handleStart} disabled={isLoading}>
              {isLoading ? '启动中...' : '▶ 启动'}
            </button>
          </div>
        </div>
      )}

      {/* Terminal Container */}
      <div
        ref={containerRef}
        className="terminal-container"
        tabIndex={0}
        onClick={() => termRef.current?.focus()}
      />

      <style>{`
        .terminal-wrapper {
          display: flex;
          flex-direction: column;
          height: 100%;
          background: #0d0d1a;
        }

        /* Config Panel */
        .config-panel {
          background: #14142b;
          border-bottom: 1px solid #1e293b;
          max-height: 60%;
          overflow-y: auto;
        }

        .config-panel-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 12px 16px;
          border-bottom: 1px solid #1e293b;
        }

        .config-panel-header h3 {
          margin: 0;
          font-size: 14px;
          color: #e2e8f0;
        }

        .config-panel-body {
          padding: 16px;
        }

        .config-saved-section {
          margin-bottom: 16px;
        }

        .config-saved-section label {
          display: block;
          font-size: 12px;
          color: #94a3b8;
          margin-bottom: 8px;
        }

        .config-list {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .config-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 8px 12px;
          background: #0d0d1a;
          border: 1px solid #1e293b;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s;
        }

        .config-item:hover {
          border-color: #334155;
        }

        .config-item.selected {
          border-color: #7c3aed;
          background: rgba(124, 58, 237, 0.1);
        }

        .config-item.default {
          border-left: 3px solid #4ade80;
        }

        .config-name {
          font-size: 13px;
          color: #e2e8f0;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .default-badge {
          font-size: 10px;
          padding: 2px 6px;
          background: rgba(74, 222, 128, 0.2);
          color: #4ade80;
          border-radius: 4px;
        }

        .config-actions {
          display: flex;
          gap: 4px;
        }

        .btn-icon {
          width: 24px;
          height: 24px;
          border: none;
          background: transparent;
          color: #64748b;
          cursor: pointer;
          border-radius: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
        }

        .btn-icon:hover {
          background: #1e293b;
          color: #e2e8f0;
        }

        .btn-icon.btn-danger:hover {
          background: rgba(248, 113, 113, 0.2);
          color: #f87171;
        }

        /* Form */
        .config-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .form-row {
          display: flex;
          gap: 12px;
        }

        .form-row.two-col > .form-group {
          flex: 1;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          flex: 1;
        }

        .form-group label {
          font-size: 12px;
          color: #94a3b8;
          margin-bottom: 4px;
        }

        .form-group input,
        .form-group textarea {
          padding: 8px 12px;
          background: #0d0d1a;
          border: 1px solid #334155;
          border-radius: 6px;
          color: #e2e8f0;
          font-size: 13px;
          font-family: 'SF Mono', monospace;
        }

        .form-group input:focus,
        .form-group textarea:focus {
          outline: none;
          border-color: #7c3aed;
        }

        .form-group textarea {
          resize: vertical;
          min-height: 60px;
        }

        .form-error {
          padding: 8px 12px;
          background: rgba(248, 113, 113, 0.1);
          border: 1px solid rgba(248, 113, 113, 0.3);
          border-radius: 6px;
          color: #f87171;
          font-size: 13px;
        }

        .form-actions {
          display: flex;
          gap: 8px;
          margin-top: 8px;
        }

        /* Buttons */
        .btn {
          padding: 8px 16px;
          background: #334155;
          border: none;
          border-radius: 6px;
          color: #e2e8f0;
          font-size: 13px;
          cursor: pointer;
          transition: all 0.15s;
        }

        .btn:hover {
          background: #475569;
        }

        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .btn-sm {
          padding: 6px 12px;
          font-size: 12px;
        }

        .btn-primary {
          background: #7c3aed;
        }

        .btn-primary:hover {
          background: #8b5cf6;
        }

        .btn-success {
          background: #16a34a;
        }

        .btn-success:hover {
          background: #22c55e;
        }

        .btn-danger {
          background: #7f1d1d;
          color: #fca5a5;
        }

        .btn-danger:hover {
          background: #991b1b;
        }

        /* Status Bar */
        .terminal-status-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 16px;
          background: #14142b;
          border-bottom: 1px solid #1e293b;
        }

        .status-info {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .status-indicator {
          font-size: 12px;
        }

        .status-indicator.running {
          color: #4ade80;
        }

        .status-indicator.stopped {
          color: #64748b;
        }

        .status-text {
          font-size: 13px;
          color: #e2e8f0;
        }

        .status-detail {
          font-size: 12px;
          color: #64748b;
          font-family: 'SF Mono', monospace;
          margin-left: 8px;
        }

        .status-actions {
          display: flex;
          gap: 8px;
        }

        /* Terminal Container */
        .terminal-container {
          flex: 1;
          padding: 8px;
          overflow: hidden;
        }

        .terminal-container:focus {
          outline: none;
        }
      `}</style>
    </div>
  )
}
