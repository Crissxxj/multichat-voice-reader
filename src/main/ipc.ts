import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, clipboard, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { z, ZodError } from 'zod'
import {
  KickConnectRequestSchema,
  SettingsPatchSchema
} from '@shared/schemas'
import type { TtsProviderId } from '@shared/types'
import type { ApplicationContext } from './app-context'
import { OpenAiTtsProvider } from './services/tts/openai-tts-provider'
import { AzureSpeechProvider } from './services/tts/azure-speech-provider'
import { getDevelopmentRendererUrl, isTrustedRendererUrl } from './renderer-security'

const TtsProviderSchema = z.enum(['windows-onecore', 'windows-sapi', 'azure', 'openai'])
const JobIdSchema = z.string().min(1).max(200)
const RENDERER_FILE_URL = pathToFileURL(
  join(__dirname, '../renderer/index.html')
).toString()

function validateInput<T>(schema: z.ZodType<T>, value: unknown): T {
  try {
    return schema.parse(value)
  } catch (error) {
    if (error instanceof ZodError) {
      const issue = error.issues[0]
      const field = issue?.path.join('.') || 'datos'
      throw new Error(`Valor no válido en «${field}»: ${issue?.message ?? 'entrada inválida'}`)
    }
    throw new Error('Los datos enviados no son válidos.')
  }
}

function assertTrustedSender(event: IpcMainInvokeEvent, context: ApplicationContext): void {
  if (!context.isTrustedWebContents(event.sender)) {
    throw new Error('Origen IPC no autorizado.')
  }
  const frameUrl = event.senderFrame?.url
  const developmentUrl = getDevelopmentRendererUrl(
    app.isPackaged,
    process.env['ELECTRON_RENDERER_URL']
  )
  if (!frameUrl || !isTrustedRendererUrl(frameUrl, developmentUrl, RENDERER_FILE_URL)) {
    throw new Error('Origen IPC no autorizado.')
  }
}

interface IpcHandlerOptions {
  openChatWindow: () => Promise<void>
}

export function registerIpcHandlers(context: ApplicationContext, options: IpcHandlerOptions): void {
  ipcMain.handle('app:getSnapshot', (event) => {
    assertTrustedSender(event, context)
    return context.getSnapshot()
  })

  ipcMain.handle('app:copyText', (event, rawText) => {
    assertTrustedSender(event, context)
    const text = validateInput(z.string().min(1).max(4096), rawText)
    clipboard.writeText(text)
  })

  ipcMain.handle('chat:open', async (event) => {
    assertTrustedSender(event, context)
    await options.openChatWindow()
  })

  ipcMain.handle('settings:update', async (event, rawPatch) => {
    assertTrustedSender(event, context)
    const patch = validateInput(SettingsPatchSchema, rawPatch)
    await context.store.updateSettings(patch)
    context.notifySettingsChanged()
    return context.getSnapshot()
  })

  ipcMain.handle('kick:connect', async (event, rawRequest) => {
    assertTrustedSender(event, context)
    const request = validateInput(KickConnectRequestSchema, rawRequest)
    return context.connector.connect(request)
  })

  ipcMain.handle('kick:disconnect', async (event) => {
    assertTrustedSender(event, context)
    return context.connector.disconnect()
  })

  ipcMain.handle('kick:status', (event) => {
    assertTrustedSender(event, context)
    return context.connector.getStatus()
  })

  ipcMain.handle('tiktok:connect', async (event) => {
    assertTrustedSender(event, context)
    return context.tiktokConnector.connect()
  })

  ipcMain.handle('tiktok:disconnect', async (event) => {
    assertTrustedSender(event, context)
    return context.tiktokConnector.disconnect()
  })

  ipcMain.handle('tiktok:status', (event) => {
    assertTrustedSender(event, context)
    return context.tiktokConnector.getStatus()
  })

  ipcMain.handle('tts:getVoices', async (event, rawProvider) => {
    assertTrustedSender(event, context)
    const provider = rawProvider
      ? validateInput(TtsProviderSchema, rawProvider) as TtsProviderId
      : undefined
    return context.ttsManager.listVoices(provider)
  })

  ipcMain.handle('tts:test', async (event) => {
    assertTrustedSender(event, context)
    await context.ttsManager.testVoice()
  })

  ipcMain.handle('tts:pause', (event) => {
    assertTrustedSender(event, context)
    return context.ttsManager.pause()
  })

  ipcMain.handle('tts:resume', (event) => {
    assertTrustedSender(event, context)
    return context.ttsManager.resume()
  })

  ipcMain.handle('tts:setMuted', (event, rawMuted) => {
    assertTrustedSender(event, context)
    const muted = validateInput(z.boolean(), rawMuted)
    return context.ttsManager.setMuted(muted)
  })

  ipcMain.handle('tts:skip', (event) => {
    assertTrustedSender(event, context)
    return context.ttsManager.skip()
  })

  ipcMain.handle('tts:clear', (event) => {
    assertTrustedSender(event, context)
    return context.ttsManager.clear()
  })

  ipcMain.handle('tts:completeAudio', (event, rawJobId) => {
    assertTrustedSender(event, context)
    const jobId = validateInput(JobIdSchema, rawJobId)
    context.ttsManager.completeAudio(jobId)
  })

  ipcMain.handle('server:info', (event) => {
    assertTrustedSender(event, context)
    return context.getServerInfo()
  })

  ipcMain.handle('tunnel:start', async (event) => {
    assertTrustedSender(event, context)
    return context.tunnel.start()
  })

  ipcMain.handle('tunnel:stop', async (event) => {
    assertTrustedSender(event, context)
    return context.tunnel.stop()
  })

  ipcMain.handle('tunnel:status', (event) => {
    assertTrustedSender(event, context)
    return context.tunnel.getStatus()
  })

  ipcMain.handle('server:rotateOverlayToken', (event) => {
    assertTrustedSender(event, context)
    context.overlayServer.rotateToken()
    const info = context.getServerInfo()
    context.notifySettingsChanged()
    return info
  })

  ipcMain.handle('secrets:setOpenAiKey', async (event, rawKey) => {
    assertTrustedSender(event, context)
    const key = validateInput(z.string().trim().max(500), rawKey)
    await context.credentials.set(OpenAiTtsProvider.credentialName, key)
  })

  ipcMain.handle('secrets:setAzureKey', async (event, rawKey) => {
    assertTrustedSender(event, context)
    const key = validateInput(z.string().trim().max(500), rawKey)
    await context.credentials.set(AzureSpeechProvider.credentialName, key)
  })
}
