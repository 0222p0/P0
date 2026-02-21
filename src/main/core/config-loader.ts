import fs from 'fs'
import path from 'path'

// ---- Config shape ----

export type AdapterType = 'claude-api' | 'openai' | 'cli-process' | 'remote-agent' | 'local-llm'

export interface ClaudeAPIAdapterConfig {
  type: 'claude-api'
  name: string
  model: string
  apiKey: string
  maxTokens?: number
}

export interface OpenAIAdapterConfig {
  type: 'openai'
  name: string
  model: string
  apiKey: string
  baseUrl?: string
  maxTokens?: number
}

export interface CLIProcessAdapterConfig {
  type: 'cli-process'
  name: string
  command: string
  args: string[]
  cwd?: string
  env?: Record<string, string>
}

export interface RemoteAgentAdapterConfig {
  type: 'remote-agent'
  name: string
  endpoint: string
  auth?: string
  protocol: 'http-sse' | 'websocket'
}

export interface LocalLLMAdapterConfig {
  type: 'local-llm'
  name: string
  baseUrl: string
  model: string
}

export type AdapterConfig =
  | ClaudeAPIAdapterConfig
  | OpenAIAdapterConfig
  | CLIProcessAdapterConfig
  | RemoteAgentAdapterConfig
  | LocalLLMAdapterConfig

export interface TerminalLaunchConfig {
  /** The command to launch the terminal AI agent (e.g. "claude", "aider") */
  command: string
  /** CLI arguments passed after the command */
  args: string[]
  /** Working directory for the agent process */
  cwd: string
  /** Additional environment variables */
  env?: Record<string, string>
  /** Display name for this configuration */
  name?: string
}

export interface TerminalConfig {
  /** The command to launch the terminal AI agent (e.g. "claude", "aider") */
  agentCommand?: string
  /** Extra CLI arguments passed after the command */
  agentArgs?: string[]
  /** Adapter ID to use for terminal agent (references orchestrator.adapters) */
  adapterId?: string
  /** Whether to auto-send the orchestrator init prompt after the agent starts (default: true) */
  autoPrompt?: boolean
  /** Milliseconds to wait after spawn before sending the init prompt (default: 3000) */
  promptDelayMs?: number
  /** Saved launch configurations for quick selection */
  launchConfigs?: TerminalLaunchConfig[]
  /** Index of the default/last used launch config */
  defaultLaunchConfigIndex?: number
}

export interface ViDevConfig {
  orchestrator: {
    active: string
    adapters: Record<string, AdapterConfig>
  }
  workers: {
    defaultAdapter: string
    maxConcurrent: number
  }
  mcp: {
    port: number
  }
  playwright: {
    debugPort: number
  }
  terminal?: TerminalConfig
}

// ---- Loader ----

/**
 * Expand ${VAR_NAME} placeholders in string values using process.env.
 * Falls back to empty string if the env var is not set.
 */
function expandEnvVars(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_, varName) => process.env[varName] ?? '')
}

function expandObject(obj: unknown): unknown {
  if (typeof obj === 'string') return expandEnvVars(obj)
  if (Array.isArray(obj)) return obj.map(expandObject)
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj as Record<string, unknown>).map(([k, v]) => [k, expandObject(v)])
    )
  }
  return obj
}

let _config: ViDevConfig | null = null

export function loadConfig(configPath?: string): ViDevConfig {
  const filePath = configPath ?? path.join(process.cwd(), 'videv.config.json')

  if (!fs.existsSync(filePath)) {
    console.warn('[config-loader] videv.config.json not found at', filePath, '— using defaults')
    _config = getDefaultConfig()
    return _config
  }

  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
  _config = expandObject(raw) as ViDevConfig
  console.log('[config-loader] Loaded config, active adapter:', _config.orchestrator.active)
  return _config
}

export function getConfig(): ViDevConfig {
  if (!_config) {
    throw new Error('Config not loaded. Call loadConfig() first.')
  }
  return _config
}

/**
 * Update terminal configuration and save to file.
 */
export function updateTerminalConfig(
  updates: Partial<TerminalConfig>,
  configPath?: string
): void {
  const filePath = configPath ?? path.join(process.cwd(), 'videv.config.json')

  if (!_config) {
    throw new Error('Config not loaded. Call loadConfig() first.')
  }

  // Update in-memory config
  _config.terminal = { ..._config.terminal, ...updates }

  // Read current file content
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
  raw.terminal = { ...raw.terminal, ...updates }

  // Write back
  fs.writeFileSync(filePath, JSON.stringify(raw, null, 2) + '\n', 'utf-8')
  console.log('[config-loader] Updated terminal config')
}

function getDefaultConfig(): ViDevConfig {
  return {
    orchestrator: {
      active: 'claude-sonnet',
      adapters: {
        'claude-sonnet': {
          type: 'claude-api',
          name: 'Claude Sonnet',
          model: 'claude-sonnet-4-5',
          apiKey: process.env.ANTHROPIC_API_KEY ?? ''
        }
      }
    },
    workers: { defaultAdapter: 'claude-sonnet', maxConcurrent: 5 },
    mcp: { port: 3100 },
    playwright: { debugPort: 9222 }
  }
}
