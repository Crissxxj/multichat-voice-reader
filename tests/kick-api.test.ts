import { afterEach, describe, expect, it, vi } from 'vitest'
import { KickApi } from '../src/main/services/kick/kick-api'

describe('KickApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('usa Client Credentials y no almacena ni expone el secret en la URL', async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://id.kick.com/oauth/token')
      expect(init?.method).toBe('POST')
      const body = new URLSearchParams(String(init?.body))
      expect(body.get('grant_type')).toBe('client_credentials')
      expect(body.get('client_id')).toBe('client-id')
      expect(body.get('client_secret')).toBe('client-secret')
      expect(String(url)).not.toContain('client-secret')
      return new Response(
        JSON.stringify({ access_token: 'app-token', token_type: 'Bearer', expires_in: 3600 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const token = await new KickApi().createAppAccessToken('client-id', 'client-secret')
    expect(token).toBe('app-token')
  })

  it('crea la suscripción oficial de chat.message.sent v1', async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.kick.com/public/v1/events/subscriptions')
      expect(init?.method).toBe('POST')
      expect(init?.headers).toMatchObject({
        Authorization: 'Bearer app-token',
        'Content-Type': 'application/json'
      })
      expect(JSON.parse(String(init?.body))).toEqual({
        method: 'webhook',
        broadcaster_user_id: 1234,
        events: [{ name: 'chat.message.sent', version: 1 }]
      })
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 'subscription-id',
              broadcaster_user_id: 1234,
              event: 'chat.message.sent',
              version: 1,
              method: 'webhook'
            }
          ],
          message: 'OK'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const subscriptions = await new KickApi().subscribeToChat('app-token', 1234)
    expect(subscriptions[0]?.event).toBe('chat.message.sent')
  })

  it('obtiene la clave pública oficial desde el endpoint documentado', async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      expect(String(url)).toBe('https://api.kick.com/public/v1/public-key')
      return new Response(
        JSON.stringify({ data: { public_key: '-----BEGIN PUBLIC KEY-----\nkey\n-----END PUBLIC KEY-----' }, message: 'OK' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(new KickApi().fetchPublicKey()).resolves.toContain('BEGIN PUBLIC KEY')
  })
})
