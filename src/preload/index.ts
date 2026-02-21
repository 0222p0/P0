import { contextBridge, ipcRenderer } from 'electron'
import type { OrchestratorEvent } from '../main/core/ipc'
import type { TerminalLaunchConfig } from '../main/core/config-loader'

// Buffer up to 500 terminal data chunks so subscribers that register late
// (e.g. after PTY has already started sending output) receive the full history.
const _termBuf: string[] = []
ipcRenderer.on('terminal:data', (_: Electron.IpcRendererEvent, data: string) => {
  _termBuf.push(data)
  if (_termBuf.length > 500) _termBuf.shift()
})

contextBridge.exposeInMainWorld('videv', {
  config: {
    get: () => ipcRenderer.invoke('config:get')
  },

  spec: {
    read:    (moduleName: string)                  => ipcRenderer.invoke('spec:read', moduleName),
    readAll: ()                                    => ipcRenderer.invoke('spec:readAll'),
    list:    ()                                    => ipcRenderer.invoke('spec:list'),
    write:   (moduleName: string, content: string) => ipcRenderer.invoke('spec:write', moduleName, content)
  },

  orchestrator: {
    send:   (text: string)  => ipcRenderer.invoke('orchestrator:send', text),
    status: ()              => ipcRenderer.invoke('orchestrator:status'),
    clear:  ()              => ipcRenderer.invoke('orchestrator:clear'),
    onEvent: (cb: (event: OrchestratorEvent) => void) => {
      const handler = (_: Electron.IpcRendererEvent, event: OrchestratorEvent) => cb(event)
      ipcRenderer.on('orchestrator:event', handler)
      return () => ipcRenderer.removeListener('orchestrator:event', handler)
    }
  },

  terminal: {
    // Get saved launch configurations
    getLaunchConfigs: () => ipcRenderer.invoke('terminal:getLaunchConfigs'),

    // Save a new launch config
    saveLaunchConfig: (config: TerminalLaunchConfig) => ipcRenderer.invoke('terminal:saveLaunchConfig', config),

    // Update an existing launch config
    updateLaunchConfig: (index: number, config: TerminalLaunchConfig) => ipcRenderer.invoke('terminal:updateLaunchConfig', index, config),

    // Delete a launch config
    deleteLaunchConfig: (index: number) => ipcRenderer.invoke('terminal:deleteLaunchConfig', index),

    // Set default launch config
    setDefaultLaunchConfig: (index: number) => ipcRenderer.invoke('terminal:setDefaultLaunchConfig', index),

    // Get current running config
    getCurrentConfig: () => ipcRenderer.invoke('terminal:getCurrentConfig'),

    // Spawn/restart the agent PTY with given config
    create: (cols: number, rows: number, config?: Partial<TerminalLaunchConfig>) =>
      ipcRenderer.invoke('terminal:create', { cols, rows, config }),

    // Restart PTY with optional different config
    restart: (config?: Partial<TerminalLaunchConfig>) => ipcRenderer.invoke('terminal:restart', config),

    // Send keystrokes to PTY (fire-and-forget, high frequency)
    input: (data: string) =>
      ipcRenderer.send('terminal:input', data),

    // Notify PTY of terminal resize
    resize: (cols: number, rows: number) =>
      ipcRenderer.invoke('terminal:resize', cols, rows),

    // Kill the current PTY session
    kill: () => ipcRenderer.invoke('terminal:kill'),

    // Subscribe to PTY output data.
    // Immediately replays buffered chunks so late subscribers see past output.
    onData: (cb: (data: string) => void) => {
      _termBuf.forEach(chunk => cb(chunk))
      const handler = (_: Electron.IpcRendererEvent, data: string) => cb(data)
      ipcRenderer.on('terminal:data', handler)
      return () => ipcRenderer.removeListener('terminal:data', handler)
    }
  }
})
