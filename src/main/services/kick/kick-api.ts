const API_BASE_URL = 'https://api.kick.com'
const OAUTH_TOKEN_URL = 'https://id.kick.com/oauth/token'

interface KickApiEnvelope<T> {
  data: T
  message?: string
}

interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
}

export interface KickChannel {
  broadcaster_user_id: number
  slug: string
  stream_title?: string
  stream?: { is_live?: boolean }
}

export interface KickEventSubscription {
  id: string
  app_id?: string
  broadcaster_user_id: number
  event: string
  version: number
  method?: string
}

export class KickApiError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'KickApiError'
  }
}

async function parseError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as {
      message?: string
      error?: string
      error_description?: string
    }
    return (
      payload.error_description ||
      payload.message ||
      payload.error ||
      `Kick API respondió con HTTP ${response.status}`
    )
  } catch {
    return `Kick API respondió con HTTP ${response.status}`
  }
}

export class KickApi {
  async createAppAccessToken(clientId: string, clientSecret: string): Promise<string> {
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret
    })

    let response: Response
    try {
      response = await fetch(OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(15_000)
      })
    } catch {
      throw new KickApiError('No se pudo contactar con el servidor OAuth de Kick.')
    }

    if (!response.ok) {
      throw new KickApiError(await parseError(response), response.status)
    }

    const payload = (await response.json()) as TokenResponse
    if (!payload.access_token) {
      throw new KickApiError('Kick no devolvió un token de acceso válido.')
    }
    return payload.access_token
  }

  async getChannelBySlug(slug: string, accessToken: string): Promise<KickChannel> {
    const query = new URLSearchParams({ slug })
    const response = await this.request(
      `${API_BASE_URL}/public/v1/channels?${query.toString()}`,
      accessToken
    )
    const payload = (await response.json()) as KickApiEnvelope<KickChannel[]>
    const channel = payload.data?.[0]
    if (!channel) {
      throw new KickApiError(`No se encontró el canal de Kick «${slug}».`)
    }
    return channel
  }

  async listSubscriptions(accessToken: string): Promise<KickEventSubscription[]> {
    const response = await this.request(
      `${API_BASE_URL}/public/v1/events/subscriptions`,
      accessToken
    )
    const payload = (await response.json()) as KickApiEnvelope<KickEventSubscription[]>
    return payload.data ?? []
  }

  async subscribeToChat(
    accessToken: string,
    broadcasterUserId: number
  ): Promise<KickEventSubscription[]> {
    const response = await this.request(
      `${API_BASE_URL}/public/v1/events/subscriptions`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'webhook',
          broadcaster_user_id: broadcasterUserId,
          events: [{ name: 'chat.message.sent', version: 1 }]
        })
      }
    )
    const payload = (await response.json()) as KickApiEnvelope<KickEventSubscription[]>
    return payload.data ?? []
  }

  async deleteSubscription(accessToken: string, subscriptionId: string): Promise<void> {
    const query = new URLSearchParams({ id: subscriptionId })
    const response = await this.request(
      `${API_BASE_URL}/public/v1/events/subscriptions?${query.toString()}`,
      accessToken,
      { method: 'DELETE' }
    )
    if (!response.ok) {
      throw new KickApiError(await parseError(response), response.status)
    }
  }

  async fetchPublicKey(): Promise<string> {
    let response: Response
    try {
      response = await fetch(`${API_BASE_URL}/public/v1/public-key`, {
        redirect: 'error',
        signal: AbortSignal.timeout(10_000)
      })
    } catch {
      throw new KickApiError('No se pudo obtener la clave pública de Kick.')
    }
    if (!response.ok) {
      throw new KickApiError(await parseError(response), response.status)
    }
    const payload = (await response.json()) as KickApiEnvelope<{ public_key: string }>
    if (!payload.data?.public_key) {
      throw new KickApiError('Kick no devolvió una clave pública válida.')
    }
    return payload.data.public_key
  }

  private async request(
    url: string,
    accessToken: string,
    init: RequestInit = {}
  ): Promise<Response> {
    let response: Response
    try {
      response = await fetch(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          ...(init.headers ?? {})
        },
        redirect: 'error',
        signal: AbortSignal.timeout(15_000)
      })
    } catch {
      throw new KickApiError('No se pudo contactar con la API de Kick.')
    }

    if (!response.ok) {
      throw new KickApiError(await parseError(response), response.status)
    }
    return response
  }
}
