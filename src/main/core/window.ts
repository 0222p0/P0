import { BrowserWindow, shell } from 'electron'
import path from 'path'

let _mainWindow: BrowserWindow | null = null

export function createMainWindow(): BrowserWindow {
  _mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'ViDev',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      // Enable remote debugging so Playwright can connect via CDP
      devTools: true
    },
    show: false  // Show after ready-to-show to avoid flash
  })

  _mainWindow.once('ready-to-show', () => {
    _mainWindow?.show()
  })

  // Open external links in the default browser, not Electron
  _mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  return _mainWindow
}

export function getMainWindow(): BrowserWindow | null {
  return _mainWindow
}
