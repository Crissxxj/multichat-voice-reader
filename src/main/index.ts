import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, session, shell } from 'electron'
import { ApplicationContext } from './app-context'
import { registerIpcHandlers } from './ipc'
import { logger } from './utils/logger'
import {
  getDevelopmentRendererUrl,
  isAllowedRendererResourceUrl,
  isTrustedRendererUrl
} from './renderer-security'

const RENDERER_FILE_URL = pathToFileURL(
  join(__dirname, '../renderer/index.html')
).toString()

function developmentRendererUrl(): string | undefined {
  return getDevelopmentRendererUrl(
    app.isPackaged,
    process.env['ELECTRON_RENDERER_URL']
  )
}

let mainWindow: BrowserWindow | null = null
let chatWindow: BrowserWindow | null = null
let applicationContext: ApplicationContext | null = null
let isQuitting = false

async function createWindow(): Promise<void> {
  if (!applicationContext) throw new Error('El contexto de la aplicación no está listo.')

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    backgroundColor: '#070b14',
    title: 'MultiChat Voice Reader',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      spellcheck: false,
      allowRunningInsecureContent: false
    }
  })

  applicationContext.setWindow(mainWindow)

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    applicationContext?.setWindow(null)
    mainWindow = null
    chatWindow?.close()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url)
      const allowedHosts = new Set([
        'kick.com',
        'www.kick.com',
        'vb-audio.com',
        'www.vb-audio.com',
        'obsproject.com',
        'www.obsproject.com',
        'developers.tiktok.com',
        'tikfinity.zerody.one'
      ])
      if (parsed.protocol === 'https:' && allowedHosts.has(parsed.hostname)) {
        void shell.openExternal(url)
      }
    } catch {
      // Las URL no válidas se descartan.
    }
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault())
  mainWindow.webContents.on('will-attach-webview', (event) => event.preventDefault())

  const rendererUrl = developmentRendererUrl()
  if (rendererUrl) {
    await mainWindow.loadURL(rendererUrl)
  } else {
    await mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

async function createChatWindow(): Promise<void> {
  if (!applicationContext) throw new Error('El contexto de la aplicación no está listo.')
  if (chatWindow && !chatWindow.isDestroyed()) {
    if (chatWindow.isMinimized()) chatWindow.restore()
    chatWindow.focus()
    return
  }

  const window = new BrowserWindow({
    width: 720,
    height: 860,
    minWidth: 380,
    minHeight: 480,
    show: false,
    backgroundColor: '#070b14',
    title: 'Chat unificado · MultiChat Voice Reader',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      spellcheck: false,
      allowRunningInsecureContent: false
    }
  })
  chatWindow = window
  applicationContext.registerWindow(window)
  window.once('ready-to-show', () => window.show())
  window.on('page-title-updated', (event) => event.preventDefault())
  window.on('closed', () => {
    applicationContext?.unregisterWindow(window)
    if (chatWindow === window) chatWindow = null
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.webContents.on('will-attach-webview', (event) => event.preventDefault())

  const rendererUrl = developmentRendererUrl()
  if (rendererUrl) {
    const url = new URL(rendererUrl)
    url.searchParams.set('view', 'chat')
    await window.loadURL(url.toString())
  } else {
    await window.loadFile(join(__dirname, '../renderer/index.html'), { query: { view: 'chat' } })
  }
}

function isTrustedRenderer(webContents: Electron.WebContents | null): boolean {
  if (!webContents) return false
  return isTrustedRendererUrl(
    webContents.getURL(),
    developmentRendererUrl(),
    RENDERER_FILE_URL
  )
}

function configureSessionSecurity(): void {
  const defaultSession = session.defaultSession
  defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(
      permission === 'speaker-selection' && isTrustedRenderer(webContents)
    )
  })
  defaultSession.setPermissionCheckHandler((webContents, permission) => {
    return (
      permission === 'speaker-selection' && isTrustedRenderer(webContents)
    )
  })
  defaultSession.webRequest.onBeforeRequest((details, callback) => {
    callback({
      cancel: !isAllowedRendererResourceUrl(
        details.url,
        developmentRendererUrl()
      )
    })
  })
  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'X-Content-Type-Options': ['nosniff'],
        'Referrer-Policy': ['no-referrer']
      }
    })
  })
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.multichat.voicereader')
    configureSessionSecurity()

    try {
      applicationContext = await ApplicationContext.create(app.getPath('userData'))
      registerIpcHandlers(applicationContext, { openChatWindow: createChatWindow })
      await createWindow()

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) void createWindow()
      })
    } catch (error) {
      logger.error('Main', 'No se pudo iniciar MultiChat Voice Reader', error)
      app.quit()
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', (event) => {
    if (isQuitting || !applicationContext) return
    event.preventDefault()
    isQuitting = true
    void applicationContext
      .stop()
      .catch((error) => logger.warn('Main', 'Error al cerrar servicios', error))
      .finally(() => app.quit())
  })
}
