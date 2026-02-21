import { WebContentsView, BrowserWindow } from 'electron'

let _browserView: WebContentsView | null = null

export interface BrowserViewBounds {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Create an embedded WebContentsView for the user's web app.
 * The view is added as a child view to the main window.
 * Electron 32+ uses WebContentsView (replaces deprecated BrowserView).
 */
export function createBrowserView(mainWindow: BrowserWindow): WebContentsView {
  _browserView = new WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  })

  mainWindow.contentView.addChildView(_browserView)

  // Default: hidden until a web app is started
  _browserView.setBounds({ x: 0, y: 0, width: 0, height: 0 })

  return _browserView
}

export function getBrowserView(): WebContentsView | null {
  return _browserView
}

export function setBrowserViewBounds(bounds: BrowserViewBounds): void {
  _browserView?.setBounds(bounds)
}

export function showBrowserView(mainWindow: BrowserWindow, bounds: BrowserViewBounds): void {
  if (!_browserView) return
  _browserView.setBounds(bounds)
}

export function hideBrowserView(): void {
  _browserView?.setBounds({ x: 0, y: 0, width: 0, height: 0 })
}

export function navigateBrowserView(url: string): void {
  _browserView?.webContents.loadURL(url)
}
