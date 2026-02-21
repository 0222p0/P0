import { ipcMain, BrowserWindow } from 'electron'
import { spawnAgentPty, type PtySession } from './pty-manager'
import { getConfig, updateTerminalConfig, type TerminalLaunchConfig } from '../core/config-loader'
import { ORCHESTRATOR_INIT_MESSAGE } from '../orchestrator/prompts'

let _session: PtySession | null = null
let _mainWindow: BrowserWindow | null = null
let _currentLaunchConfig: TerminalLaunchConfig | null = null

/** Push raw PTY bytes to renderer */
function pushData(data: string) {
  if (_mainWindow && !_mainWindow.isDestroyed()) {
    _mainWindow.webContents.send('terminal:data', data)
  }
}

/** Resolve launch config from various sources */
function resolveLaunchConfig(configInput?: Partial<TerminalLaunchConfig>): TerminalLaunchConfig | null {
  const cfg = getConfig()

  // 1. If full config provided, use it
  if (configInput?.command) {
    return {
      command: configInput.command,
      args: configInput.args ?? [],
      cwd: configInput.cwd ?? process.cwd(),
      env: configInput.env,
      name: configInput.name ?? 'Custom'
    }
  }

  // 2. Try to use saved launch configs
  if (cfg.terminal?.launchConfigs && cfg.terminal.launchConfigs.length > 0) {
    const index = cfg.terminal.defaultLaunchConfigIndex ?? 0
    const savedConfig = cfg.terminal.launchConfigs[index]
    if (savedConfig) {
      return {
        command: savedConfig.command,
        args: savedConfig.args ?? [],
        cwd: savedConfig.cwd ?? process.cwd(),
        env: savedConfig.env,
        name: savedConfig.name ?? `Config ${index + 1}`
      }
    }
  }

  // 3. Fallback to legacy terminal config
  if (cfg.terminal?.agentCommand) {
    return {
      command: cfg.terminal.agentCommand,
      args: cfg.terminal.agentArgs ?? [],
      cwd: process.cwd(),
      name: 'Legacy Config'
    }
  }

  // 4. Find first CLI adapter from orchestrator.adapters
  for (const [id, adapter] of Object.entries(cfg.orchestrator.adapters)) {
    if (adapter.type === 'cli-process') {
      return {
        command: adapter.command,
        args: adapter.args,
        cwd: adapter.cwd ?? process.cwd(),
        name: adapter.name
      }
    }
  }

  return null
}

/** Spawn the agent PTY session with given config */
function startSession(
  cols = 220,
  rows = 50,
  launchConfig?: Partial<TerminalLaunchConfig>
): { ok: boolean; error?: string; config?: TerminalLaunchConfig } {
  if (_session) {
    _session.kill()
    _session = null
    _currentLaunchConfig = null
  }

  const config = resolveLaunchConfig(launchConfig)

  if (!config) {
    const error = '没有可用的 Agent 启动配置。请在终端面板中配置启动参数。'
    console.error('[terminal]', error)
    pushData(`\x1b[31m[错误] ${error}\x1b[0m\r\n`)
    return { ok: false, error }
  }

  const { command, args, cwd, env, name } = config
  const cfg = getConfig().terminal ?? {}
  const autoPrompt = cfg.autoPrompt !== false // default true
  const promptDelayMs = cfg.promptDelayMs ?? 3000

  try {
    _session = spawnAgentPty({ command, args, cwd, cols, rows, env })
    _currentLaunchConfig = config

    _session.onData(pushData)

    _session.onExit((code) => {
      pushData(`\r\n\x1b[33m[Agent "${name}" 已退出，exit code: ${code}]\x1b[0m\r\n`)
      pushData(`\x1b[90m按 Enter 重新启动，或点击上方按钮切换配置…\x1b[0m\r\n`)
      _session = null
    })

    console.log(`[terminal] Agent PTY started: ${command} ${args.join(' ')} (cwd: ${cwd})`)

    // Auto-send the orchestrator init prompt after the agent has had time to start
    if (autoPrompt) {
      setTimeout(() => {
        if (_session) {
          _session.write(ORCHESTRATOR_INIT_MESSAGE + '\r')
          console.log('[terminal] sent orchestrator init prompt')
        }
      }, promptDelayMs)
    }

    return { ok: true, config }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[terminal] Failed to start agent PTY:', msg)
    pushData(`\x1b[31m[错误] 无法启动 ${command}: ${msg}\x1b[0m\r\n`)
    _currentLaunchConfig = null
    return { ok: false, error: msg }
  }
}

/**
 * Called from core/index.ts after the window is ready.
 * Does NOT auto-start PTY anymore — user must configure and start from UI.
 */
export function autoStartPty(mainWindow: BrowserWindow): void {
  _mainWindow = mainWindow
  console.log('[terminal] PTY ready — waiting for user configuration')
}

export function registerTerminalIpcHandlers(mainWindow: BrowserWindow): void {
  _mainWindow = mainWindow

  // Get saved launch configs
  ipcMain.handle('terminal:getLaunchConfigs', () => {
    const cfg = getConfig().terminal ?? {}
    return {
      configs: cfg.launchConfigs ?? [],
      defaultIndex: cfg.defaultLaunchConfigIndex ?? 0
    }
  })

  // Save a new launch config
  ipcMain.handle('terminal:saveLaunchConfig', (_e, config: TerminalLaunchConfig) => {
    try {
      const cfg = getConfig().terminal ?? {}
      const configs = [...(cfg.launchConfigs ?? [])]
      configs.push(config)
      updateTerminalConfig({ launchConfigs: configs })
      return { ok: true, index: configs.length - 1 }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  // Update a launch config
  ipcMain.handle('terminal:updateLaunchConfig', (_e, index: number, config: TerminalLaunchConfig) => {
    try {
      const cfg = getConfig().terminal ?? {}
      const configs = [...(cfg.launchConfigs ?? [])]
      configs[index] = config
      updateTerminalConfig({ launchConfigs: configs })
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  // Delete a launch config
  ipcMain.handle('terminal:deleteLaunchConfig', (_e, index: number) => {
    try {
      const cfg = getConfig().terminal ?? {}
      const configs = [...(cfg.launchConfigs ?? [])]
      configs.splice(index, 1)
      const updates: Parameters<typeof updateTerminalConfig>[0] = { launchConfigs: configs }
      // Adjust default index if needed
      if (cfg.defaultLaunchConfigIndex !== undefined && cfg.defaultLaunchConfigIndex >= index) {
        updates.defaultLaunchConfigIndex = Math.max(0, cfg.defaultLaunchConfigIndex - 1)
      }
      updateTerminalConfig(updates)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  // Set default launch config
  ipcMain.handle('terminal:setDefaultLaunchConfig', (_e, index: number) => {
    try {
      updateTerminalConfig({ defaultLaunchConfigIndex: index })
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  // Get current running config
  ipcMain.handle('terminal:getCurrentConfig', () => {
    return _currentLaunchConfig
  })

  // Start PTY with config
  ipcMain.handle('terminal:create', (_e, opts: { cols: number; rows: number; config?: Partial<TerminalLaunchConfig> }) => {
    const result = startSession(opts.cols, opts.rows, opts.config)
    return { ...result, reused: false }
  })

  // User keystroke / text → PTY stdin
  ipcMain.on('terminal:input', (_e, data: string) => {
    if (_session) {
      _session.write(data)
    } else {
      // PTY dead — notify user to configure and start
      pushData('\x1b[33m[终端未启动，请配置并启动 Agent]\x1b[0m\r\n')
    }
  })

  // Terminal resize
  ipcMain.handle('terminal:resize', (_e, cols: number, rows: number) => {
    _session?.resize(cols, rows)
    return { ok: true }
  })

  // Kill
  ipcMain.handle('terminal:kill', () => {
    _session?.kill()
    _session = null
    _currentLaunchConfig = null
    return { ok: true }
  })

  // Restart with same or different config
  ipcMain.handle('terminal:restart', (_e, config?: Partial<TerminalLaunchConfig>) => {
    const result = startSession(220, 50, config)
    return result
  })
}
