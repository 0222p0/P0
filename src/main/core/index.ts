import { app } from 'electron'
import path from 'path'
import { initDatabase } from '../database/connection'
import { setSpecsDir } from '../spec-engine/reader'
import { setSpecsWriteDir } from '../spec-engine/writer'
import { startSpecWatcher } from '../spec-engine/watcher'
import { loadConfig, getConfig } from './config-loader'
import { createMainWindow } from './window'
import { createBrowserView } from './browser-view'
import { registerIpcHandlers } from './ipc'
import { initOrchestrator } from '../orchestrator/index'
import { autoStartPty } from '../terminal/ipc-bridge'
import { connectPlaywright } from '../playwright/connection'
import { startConsoleListener } from '../playwright/console-listener'
import { startNetworkListener } from '../playwright/network-listener'

// Enable Chromium remote debugging so Playwright can connect via CDP
app.commandLine.appendSwitch('remote-debugging-port', '9222')

app.whenReady().then(async () => {
  // 1. Initialize database
  initDatabase()

  // 2. Initialize spec-engine
  const specsDir = path.join(app.getPath('userData'), 'specs')
  setSpecsDir(specsDir)
  setSpecsWriteDir(specsDir)

  startSpecWatcher(specsDir, (moduleName) => {
    console.log('[spec-engine] Spec changed:', moduleName)
  })

  // 3. Load config
  const configPath = path.join(process.cwd(), 'videv.config.json')
  loadConfig(configPath)

  // 4. Initialize orchestrator
  try {
    await initOrchestrator(getConfig())
  } catch (err) {
    console.error('[orchestrator] Init failed:', err)
    // Non-fatal — app still opens, user will see error when sending a message
  }

  // 5. Create main window and browser view
  const mainWindow = createMainWindow()
  createBrowserView(mainWindow)

  // 5.5 Initialize Playwright connection and listeners
  mainWindow.webContents.once('did-finish-load', async () => {
    try {
      // Connect Playwright via CDP
      await connectPlaywright({ debugPort: 9222 })
      
      // Start console and network listeners
      await startConsoleListener()
      await startNetworkListener()
      
      console.log('[playwright] Initialized successfully')
    } catch (err) {
      console.warn('[playwright] Initialization failed:', err)
    }
  })

  // 6. Register IPC handlers
  registerIpcHandlers({ mainWindow })

  // 7. Auto-start the claude PTY (Orchestrator backend)
  // Wait for the window to be ready so PTY output can reach the renderer
  mainWindow.webContents.once('did-finish-load', () => {
    autoStartPty(mainWindow)
  })

  // 8. Load renderer
  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  const { BrowserWindow } = require('electron')
  if (BrowserWindow.getAllWindows().length === 0) {
    const { createMainWindow } = require('./window')
    createMainWindow()
  }
})
