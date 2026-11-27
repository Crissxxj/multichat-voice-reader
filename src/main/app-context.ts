import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import type { BrowserWindow, WebContents } from 'electron'
import type {
  AppSnapshot,
  AudioJob,
  NormalizedMessage,
  PlatformStatus,
  ServerInfo,
  TtsState,
  TunnelStatus
} from '@shared/types'
import { AppStore } from './services/app-store'
import { CredentialStore } from './services/credential-store'
import { KickApi } from './services/kick/kick-api'
import { KickConnector } from './services/kick/kick-connector'
import { KickWebhookServer } from './services/kick/kick-webhook-server'
import { LocalOverlayServer } from './services/local-overlay-server'
import { MessagePipeline } from './services/message-pipeline'
import { TtsManager } from './services/tts/tts-manager'
import { TikFinityConnector } from './services/tikfinity/tikfinity-connector'
import { CloudflareTunnelManager } from './services/tunnel/cloudflare-tunnel-manager'

const KICK_WEBHOOK_PATH_CREDENTIAL = 'kick.webhookPath'

export class ApplicationContext {
  readonly store: AppStore
  readonly credentials: CredentialStore
  readonly overlayServer: LocalOverlayServer
  readonly webhookServer: KickWebhookServer
  readonly connector: KickConnector
  readonly tiktokConnector: TikFinityConnector
  readonly ttsManager: TtsManager
  readonly pipeline: MessagePipeline
  readonly tunnel: CloudflareTunnelManager

  private serverInfo: ServerInfo | null = null
  private readonly rendererWindows = new Set<BrowserWindow>()
  window: BrowserWindow | null = null

  private constructor(
    userDataPath: string,
    store: AppStore,
    credentials: CredentialStore
  ) {
    this.store = store
    this.credentials = credentials

    let pipeline: MessagePipeline
    this.overlayServer = new LocalOverlayServer(
      () => pipeline?.list() ?? [],
      () => this.store.getSettings()
    )

    this.ttsManager = new TtsManager(
      this.store,
      this.credentials,
      join(userDataPath, 'tts-temp'),
      (state) => this.sendTtsState(state),
      (job) => this.sendAudio(job)
    )

    const kickApi = new KickApi()
    this.connector = new KickConnector(
      kickApi,
      this.store,
      this.credentials,
      (message) => this.receiveMessage(message),
      (status) => this.sendPlatformStatus(status)
    )

    this.tiktokConnector = new TikFinityConnector(
      (message) => this.receiveMessage(message),
      (status) => this.sendPlatformStatus(status)
    )

    this.webhookServer = new KickWebhookServer(
      '/webhooks/kick/pending',
      kickApi,
      async (event) => {
        await this.connector.handleWebhookEvent(event)
      }
    )

    pipeline = new MessagePipeline(
      () => this.store.getSettings().filters,
      (accepted) => this.ttsManager.enqueue(accepted)
    )
    this.pipeline = pipeline

    this.tunnel = new CloudflareTunnelManager(
      join(userDataPath, 'tools'),
      () => `http://127.0.0.1:${this.getServerInfo().webhookPort}`,
      () => this.getServerInfo().webhookPath,
      (status) => this.sendTunnelStatus(status)
    )
  }

  static async create(userDataPath: string): Promise<ApplicationContext> {
    const store = new AppStore(userDataPath)
    const credentials = new CredentialStore(userDataPath)
    await store.initialize()
    await credentials.initialize()

    const context = new ApplicationContext(userDataPath, store, credentials)
    await context.startServers()
    return context
  }

  setWindow(window: BrowserWindow | null): void {
    if (this.window && this.window !== window) this.rendererWindows.delete(this.window)
    this.window = window
    if (window) this.rendererWindows.add(window)
  }

  registerWindow(window: BrowserWindow): void {
    this.rendererWindows.add(window)
  }

  unregisterWindow(window: BrowserWindow): void {
    this.rendererWindows.delete(window)
    if (this.window === window) this.window = null
  }

  isTrustedWebContents(webContents: WebContents | null): boolean {
    if (!webContents) return false
    for (const window of this.rendererWindows) {
      if (!window.isDestroyed() && window.webContents === webContents) return true
    }
    return false
  }

  getSnapshot(): AppSnapshot {
    return {
      settings: this.store.getSettings(),
      kickStatus: this.connector.getStatus(),
      tiktokStatus: this.tiktokConnector.getStatus(),
      ttsState: this.ttsManager.getState(),
      messages: this.pipeline.list(),
      serverInfo: this.serverInfo ? this.getServerInfo() : null,
      tunnelStatus: this.tunnel.getStatus()
    }
  }

  getServerInfo(): ServerInfo {
    if (!this.serverInfo) throw new Error('El servidor local aún no está listo.')
    this.serverInfo = this.overlayServer.getServerInfo(
      this.serverInfo.webhookPort,
      this.serverInfo.webhookPath
    )
    return this.serverInfo
  }

  async stop(): Promise<void> {
    await Promise.all([
      this.connector.disconnect(),
      this.tiktokConnector.disconnect(),
      this.tunnel.stop(),
      this.webhookServer.stop(),
      this.overlayServer.stop()
    ])
  }

  private async startServers(): Promise<void> {
    const savedPath = await this.credentials.get(KICK_WEBHOOK_PATH_CREDENTIAL)
    const webhookPath = savedPath ?? `/webhooks/kick/${randomBytes(24).toString('base64url')}`
    if (!savedPath) {
      await this.credentials.set(KICK_WEBHOOK_PATH_CREDENTIAL, webhookPath)
    }

    const webhookPort = await this.webhookServer.start()
    await this.overlayServer.start()
    this.webhookServer.setSecretPath(webhookPath)
    this.serverInfo = this.overlayServer.getServerInfo(webhookPort, webhookPath)
  }

  private receiveMessage(message: NormalizedMessage): void {
    if (!this.pipeline.ingest(message)) return
    this.sendToRenderers('messages:new', message)
  }

  private sendTtsState(state: TtsState): void {
    this.sendToRenderers('tts:state', state)
  }

  private sendAudio(job: AudioJob): void {
    this.sendToRenderers('tts:audio', job)
  }

  private sendPlatformStatus(status: PlatformStatus): void {
    this.sendToRenderers('platform:status', status)
  }

  private sendTunnelStatus(status: TunnelStatus): void {
    this.sendToRenderers('tunnel:status', status)
  }

  private sendToRenderers(channel: string, payload: unknown): void {
    for (const window of this.rendererWindows) {
      if (!window.isDestroyed()) window.webContents.send(channel, payload)
    }
  }

  notifySettingsChanged(): void {
    this.sendToRenderers('settings:changed', this.store.getSettings())
  }
}
