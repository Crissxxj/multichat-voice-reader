import type {
  KickConnectRequest,
  NormalizedMessage,
  PlatformConnector,
  PlatformStatus
} from '@shared/types'
import type { AppStore } from '../app-store'
import type { CredentialStore } from '../credential-store'
import { logger } from '../../utils/logger'
import { KickApi, KickApiError, type KickEventSubscription } from './kick-api'
import { KickChatEventSchema, normalizeKickChatEvent } from './kick-normalizer'
import type { KickWebhookRequest } from './kick-webhook-server'

const CLIENT_SECRET_CREDENTIAL = 'kick.clientSecret'

export class KickConnector implements PlatformConnector<KickConnectRequest> {
  readonly platform = 'kick' as const
  private status: PlatformStatus = {
    platform: 'kick',
    label: 'Kick',
    state: 'disconnected',
    detail: 'Desconectado'
  }
  private accessToken: string | null = null
  private clientSecret = ''
  private subscriptionId: string | null = null
  private monitorTimer: NodeJS.Timeout | null = null
  private reconnectAttempt = 0

  constructor(
    private readonly api: KickApi,
    private readonly store: AppStore,
    private readonly credentials: CredentialStore,
    private readonly onMessage: (message: NormalizedMessage) => void,
    private readonly onStatus: (status: PlatformStatus) => void
  ) {}

  getStatus(): PlatformStatus {
    return { ...this.status }
  }

  async connect(request: KickConnectRequest): Promise<PlatformStatus> {
    if (this.status.state === 'connecting') return this.getStatus()
    this.subscriptionId = null
    this.setStatus({ state: 'connecting', detail: 'Autenticando con Kick…' })

    try {
      const storedSecret = await this.credentials.get(CLIENT_SECRET_CREDENTIAL)
      const clientSecret = request.clientSecret.trim() || storedSecret
      if (!clientSecret) {
        throw new Error('Indica el Client Secret de la aplicación de Kick.')
      }

      const accessToken = await this.api.createAppAccessToken(
        request.clientId.trim(),
        clientSecret
      )
      const channel = await this.api.getChannelBySlug(
        request.channelSlug.trim().toLocaleLowerCase('en-US'),
        accessToken
      )
      const subscription = await this.ensureSubscription(
        accessToken,
        channel.broadcaster_user_id
      )
      this.subscriptionId = subscription.id

      this.accessToken = accessToken
      this.clientSecret = clientSecret
      await this.credentials.set(CLIENT_SECRET_CREDENTIAL, clientSecret)
      await this.store.updateSettings({
        kick: {
          channelSlug: channel.slug,
          clientId: request.clientId.trim(),
          broadcasterUserId: channel.broadcaster_user_id
        }
      })

      this.reconnectAttempt = 0
      this.startMonitor()
      this.setStatus({
        state: 'connected',
        channel: channel.slug,
        detail:
          'Suscripción activa. El túnel HTTPS público debe reenviar el webhook a la ruta local.'
      })
      return this.getStatus()
    } catch (error) {
      const detail = this.safeError(error)
      this.setStatus({ state: 'error', detail })
      logger.warn('KickConnector', 'No se pudo completar la conexión', error)
      throw new Error(detail)
    }
  }

  async disconnect(): Promise<PlatformStatus> {
    this.stopMonitor()
    this.accessToken = null
    this.subscriptionId = null
    this.setStatus({
      state: 'disconnected',
      detail: 'Desconectado. La suscripción de Kick se conserva.'
    })
    return this.getStatus()
  }

  async handleWebhookEvent(event: KickWebhookRequest): Promise<void> {
    if (this.status.state !== 'connected') return
    const broadcasterUserId = this.store.getSettings().kick.broadcasterUserId
    if (
      !this.subscriptionId ||
      !broadcasterUserId ||
      event.subscriptionId !== this.subscriptionId ||
      event.eventType !== 'chat.message.sent' ||
      event.eventVersion !== '1'
    ) {
      logger.warn('KickConnector', 'Se descartó un webhook de otra suscripción o versión')
      return
    }

    try {
      const payload = KickChatEventSchema.parse(event.payload)
      if (payload.broadcaster.user_id !== broadcasterUserId) {
        throw new Error('Canal no autorizado')
      }
      const message = normalizeKickChatEvent(payload)
      this.status.lastMessageAt = message.timestamp
      this.onMessage(message)
    } catch {
      logger.warn('KickConnector', 'Se descartó un evento de chat no válido o de otro canal')
    }
  }

  private async ensureSubscription(
    accessToken: string,
    broadcasterUserId: number
  ): Promise<KickEventSubscription> {
    const subscriptions = await this.api.listSubscriptions(accessToken)
    const isExpectedSubscription = (subscription: KickEventSubscription): boolean =>
      subscription.broadcaster_user_id === broadcasterUserId &&
      subscription.event === 'chat.message.sent' &&
      subscription.version === 1 &&
      (subscription.method ?? 'webhook') === 'webhook' &&
      subscription.id.trim().length > 0
    const existing = subscriptions.find(isExpectedSubscription)
    if (existing) return existing

    const created = (await this.api.subscribeToChat(accessToken, broadcasterUserId))
      .find(isExpectedSubscription)
    if (!created) {
      throw new Error('Kick no devolvió una suscripción de chat válida.')
    }
    return created
  }

  private startMonitor(): void {
    this.stopMonitor()
    this.monitorTimer = setInterval(() => {
      void this.verifySubscription()
    }, 60_000)
    this.monitorTimer.unref()
  }

  private stopMonitor(): void {
    if (this.monitorTimer) clearInterval(this.monitorTimer)
    this.monitorTimer = null
  }

  private async verifySubscription(): Promise<void> {
    if (this.status.state !== 'connected') return
    const settings = this.store.getSettings()
    const broadcasterUserId = settings.kick.broadcasterUserId
    if (!broadcasterUserId || !this.accessToken) return

    try {
      const subscription = await this.ensureSubscription(this.accessToken, broadcasterUserId)
      this.subscriptionId = subscription.id
      this.reconnectAttempt = 0
      if (this.status.state !== 'connected') {
        this.setStatus({
          state: 'connected',
          channel: settings.kick.channelSlug,
          detail: 'Suscripción restaurada automáticamente.'
        })
      }
    } catch (error) {
      this.reconnectAttempt += 1
      const delay = Math.min(5 * 60_000, 15_000 * 2 ** this.reconnectAttempt)
      logger.warn('KickConnector', 'No se pudo verificar la suscripción; reintento programad', error)
      this.setStatus({
        state: 'error',
        detail: `Se perdió la suscripción. Reintento automático en ${Math.ceil(delay / 1000)} s.`
      })
      setTimeout(() => void this.reconnect(), delay).unref()
    }
  }

  private async reconnect(): Promise<void> {
    if (this.status.state === 'connected') return
    const settings = this.store.getSettings()
    if (!settings.kick.clientId || !settings.kick.channelSlug) return
    try {
      await this.connect({
        channelSlug: settings.kick.channelSlug,
        clientId: settings.kick.clientId,
        clientSecret: ''
      })
    } catch {
      // El siguiente ciclo del monitor vuelve a programmed el reintento.
    }
  }

  private setStatus(patch: Partial<PlatformStatus>): void {
    this.status = { ...this.status, ...patch }
    this.onStatus(this.getStatus())
  }

  private safeError(error: unknown): string {
    if (error instanceof KickApiError) return error.message
    if (error instanceof Error) return error.message
    return 'Ocurrió un error inesperado al conectar con Kick.'
  }
}
