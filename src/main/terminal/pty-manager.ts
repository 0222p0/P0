import * as pty from 'node-pty'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

export interface PtySession {
  write(data: string): void
  resize(cols: number, rows: number): void
  kill(): void
  onData(cb: (data: string) => void): void
  onExit(cb: (code: number) => void): void
}

/**
 * Resolve the node binary directory that should be prepended to PATH so the
 * spawned agent command runs under the correct Node.js version.
 *
 * Priority:
 *   1. NVM_BIN env var (set by `nvm use`) — most reliable when nvm is active
 *   2. .nvmrc in the project root — read the required version, find it in NVM_DIR
 */
function resolveNodeBinPath(cwd: string): string | null {
  // 1. nvm is active — NVM_BIN points directly to the right bin dir
  if (process.env.NVM_BIN && existsSync(process.env.NVM_BIN)) {
    return process.env.NVM_BIN
  }

  // 2. Look up .nvmrc and find the matching nvm installation
  const nvmDir = process.env.NVM_DIR ?? join(process.env.HOME ?? '~', '.nvm')
  try {
    const nvmrc = readFileSync(join(cwd, '.nvmrc'), 'utf-8').trim()
    const version = nvmrc.startsWith('v') ? nvmrc : `v${nvmrc}`
    const binPath = join(nvmDir, 'versions', 'node', version, 'bin')
    if (existsSync(binPath)) return binPath
  } catch { /* .nvmrc not found or unreadable */ }

  return null
}

/**
 * Spawn any terminal AI agent in a PTY.
 * The command and args are supplied by the caller (from videv.config.json).
 * Returns a PtySession for bidirectional communication.
 */
export function spawnAgentPty(options: {
  command: string
  args?: string[]
  cwd: string
  cols: number
  rows: number
  env?: Record<string, string>
}): PtySession {
  // Unset CLAUDECODE so nested-session detection doesn't block claude CLI.
  // Other agents are unaffected by this omission.
  const { CLAUDECODE: _removed, ...parentEnv } = process.env

  const env: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(parentEnv).filter(([, v]) => v !== undefined) as [string, string][]
    ),
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    ...options.env
  }

  // Prepend the correct node bin directory so the agent's shebang resolves to
  // the right node version (e.g. node 20 via nvm), not the system default.
  const nodeBinPath = resolveNodeBinPath(options.cwd)
  if (nodeBinPath) {
    env.PATH = `${nodeBinPath}:${env.PATH ?? '/usr/local/bin:/usr/bin:/bin'}`
  }

  const ptyProcess = pty.spawn(options.command, options.args ?? [], {
    name: 'xterm-256color',
    cols: options.cols,
    rows: options.rows,
    cwd: options.cwd,
    env
  })

  return {
    write(data: string) { ptyProcess.write(data) },
    resize(cols: number, rows: number) { ptyProcess.resize(cols, rows) },
    kill() { try { ptyProcess.kill() } catch { /* already dead */ } },
    onData(cb: (data: string) => void) { ptyProcess.onData(cb) },
    onExit(cb: (code: number) => void) { ptyProcess.onExit(({ exitCode }) => cb(exitCode)) }
  }
}
