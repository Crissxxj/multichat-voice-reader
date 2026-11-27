import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/defaults'
import type { AppSettings, NormalizedMessage } from '../src/shared/types'
import type { AppStore } from '../src/main/services/app-store'
import type { CredentialStore } from '../src/main/services/credential-store'
import {
  KickApi,
  type KickChannel,
  type KickEventSubscription
} from '../src/main/services/kick/kick-api'
import { KickConnector } from '../src/main/services/kick/kick-connector'
import type { KickWebhookRequest } from '../src/main/services/kick/kick-webhook-server'
import { logger } from '../src/main/utils/logger'

const subscription: KickEventSubscription = {
  id: 'subscription-1',
  broadcaster_user_id: 10,
  event: 'chat.message.sent',
  version: 1,
  method: 'webhook'
}

const payload = {
  message_id: 'message-1',
  content: 'Hola',
  created_at: '2026-01-01T12:00:00.000Z',
  broadcaster: {
    user_id: 10,
    username: 'streamer',
    channel_slug: 'channel'
  },
  sender: {
    user_id: 20,
    username: 'viewer'
  }
}

class FakeKickApi extends KickApi {
  override async createAppAccessToken(): Promise<string> {
    return 'app-access-token'
  }

  override async getChannelBySlug(): Promise<KickChannel> {
    return {
      broadcaster_user_id: 10,
      slug: 'channel'
    }
  }

  override async listSubscriptions(): Promise<KickEventSubscription[]> {
    return [subscription]
  }
}

function webhookEvent(patch: Partial<KickWebhookRequest> = {}): KickWebhookRequest {
  return {
    rawBody: Buffer.from('{}'),
    eventType: 'chat.message.sent',
    eventVersion: '1',
    messageId: 'event-1',
    subscriptionId: subscription.id,
    payload,
    ...patch
  }
}

describe('KickConnector webhook authorization', () => {
  const connectors: KickConnector[] = []

  beforeEach(() => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
  })

  afterEach(async () => {
    await Promise.all(connectors.splice(0).map((connector) => connector.disconnect()))
    vi.restoreAllMocks()
  })

  async function createConnectedConnector(): Promise<{
    connector: KickConnector
    onMessage: ReturnType<typeof vi.fn<(message: NormalizedMessage) => void>>
  }> {
    const settings: AppSettings = {
      ...structuredClone(DEFAULT_SETTINGS),
      kick: {
        channelSlug: 'channel',
        clientId: 'client-id',
        broadcasterUserId: 10
      }
    }
    const store = {
      getSettings: () => settings,
      updateSettings: vi.fn().mockResolvedValue(settings)
    } as unknown as AppStore
    const credentials = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined)
    } as unknown as CredentialStore
    const onMessage = vi.fn<(message: NormalizedMessage) => void>()
    const connector = new KickConnector(
      new FakeKickApi(),
      store,
      credentials,
      onMessage,
      vi.fn()
    )
    connectors.push(connector)
    await connector.connect({
      channelSlug: 'channel',
      clientId: 'client-id',
      clientSecret: 'test-client-secret'
    })
    return { connector, onMessage }
  }

  it('acepta el evento de la suscripción, versión y canal activos', async () => {
    const { connector, onMessage } = await createConnectedConnector()

    await connector.handleWebhookEvent(webhookEvent())

    expect(onMessage).toHaveBeenCalledTimes(1)
    expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({
      id: 'kick:message-1',
      channelId: '10',
      message: 'Hola'
    }))
  })

  it.each([
    ['otra suscripción', webhookEvent({ subscriptionId: 'subscription-attacker' })],
    ['otra versión', webhookEvent({ eventVersion: '2' })],
    ['otro tipo', webhookEvent({ eventType: 'channel.followed' })],
    ['otro canal', webhookEvent({
      payload: {
        ...payload,
        broadcaster: { ...payload.broadcaster, user_id: 999 }
      }
    })],
    ['canal ausente', webhookEvent({
      payload: {
        message_id: payload.message_id,
        content: payload.content,
        created_at: payload.created_at,
        sender: payload.sender
      }
    })]
  ])('descarta un evento firmado con %s', async (_label, event) => {
    const { connector, onMessage } = await createConnectedConnector()

    await connector.handleWebhookEvent(event)

    expect(onMessage).not.toHaveBeenCalled()
  })
})
