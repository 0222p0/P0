import { ipcMain, BrowserWindow } from 'electron'
import { getConfig } from './config-loader'
import { readSpec, readAllSpecs, listSpecs } from '../spec-engine/reader'
import { writeSpec } from '../spec-engine/writer'
import { getOrchestrator } from '../orchestrator/index'
import { registerTerminalIpcHandlers } from '../terminal/ipc-bridge'

export type OrchestratorEvent =
  | { type: 'text';        text: string }
  | { type: 'tool_start';  name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; name: string; result: string; isError: boolean }
  | { type: 'done' }
  | { type: 'error';       message: string }

interface IpcContext {
  mainWindow: BrowserWindow
}

export function registerIpcHandlers(ctx: IpcContext): void {
  const { mainWindow } = ctx

  // Helper to push events to renderer
  const emit = (event: OrchestratorEvent) => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('orchestrator:event', event)
    }
  }

  // ---- Config ----
  ipcMain.handle('config:get', () => getConfig())

  // ---- Spec ----
  ipcMain.handle('spec:read',    (_e, moduleName: string) => readSpec(moduleName))
  ipcMain.handle('spec:readAll', ()                       => readAllSpecs())
  ipcMain.handle('spec:list',    ()                       => listSpecs())
  ipcMain.handle('spec:write',   (_e, moduleName: string, content: string) => writeSpec(moduleName, content))

  // ---- Orchestrator ----
  ipcMain.handle('orchestrator:send', async (_e, userInput: string) => {
    const orch = getOrchestrator()
    // Run async, push events via webContents.send
    orch.runTask(userInput, {
      onText:       (text)             => emit({ type: 'text', text }),
      onToolStart:  (name, args)       => emit({ type: 'tool_start', name, args }),
      onToolResult: (name, result, isError) => emit({ type: 'tool_result', name, result, isError }),
      onDone:       ()                 => emit({ type: 'done' }),
      onError:      (message)          => emit({ type: 'error', message })
    }).catch(err => emit({ type: 'error', message: err.message }))
    // Return immediately — results stream via events
    return { ok: true }
  })

  ipcMain.handle('orchestrator:status', () => {
    const orch = getOrchestrator()
    return { isRunning: orch.isRunning, name: orch.name }
  })

  ipcMain.handle('orchestrator:clear', () => {
    getOrchestrator().clearHistory()
    return { ok: true }
  })

  // ---- Terminal (Claude Code PTY) ----
  registerTerminalIpcHandlers(mainWindow)
}
