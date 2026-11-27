import { generateKeyPairSync, sign } from 'node:crypto'
import { request } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KickApi } from '../src/main/services/kick/kick-api'
import {
  KickWebhookServer,
  type KickWebhookRequest
} from '../src/main/services/kick/kick-webhook-server'

class FakeKickApi extends KickApi {
  constructor(private readonly publicKey: string) {
    super()
  }

  override async fetchPublicKey(): Promise<string> {
    return this.publicKey
  }
}

describe('KickWebhookServer', () => {
  const servers: KickWebhookServer[] = []
  afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.stop()))
  })

  it('expone una sonda de salud solo en la ruta secreta', async () => {
    const server = new KickWebhookServer(
      '/webhooks/kick/test-secret',
      new FakeKickApi(''),
      () => undefined,
      0
    )
    servers.push(server)
    const port = await server.start()

    const ready = await fetch(`http://127.0.0.1:${port}/webhooks/kick/test-secret`)
    expect(ready.status).toBe(204)
    expect(ready.headers.get('x-multichat-webhook')).toBe('ready')
    expect((await fetch(`http://127.0.0.1:${port}/wrong-path`)).status).toBe(404)
  })

  it('acepta una firma válida, ignora duplicados y rechaza firmas inválidas', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
    const callback = vi.fn<(event: KickWebhookRequest) => void>()
    const server = new KickWebhookServer(
      '/webhooks/kick/test-secret',
      new FakeKickApi(publicKeyPem),
      callback,
      0
    )
    servers.push(server)
    const port = await server.start()
    const body = JSON.stringify({ message_id: 'msg-1', content: 'hola' })
    const messageId = 'event-1'
    const timestamp = new Date().toISOString()
    const signature = sign(
      'RSA-SHA256',
      Buffer.concat([
        Buffer.from(`${messageId}.${timestamp}.`),
        Buffer.from(body)
      ]),
      privateKey
    ).toString('base64')

    const headers = {
      'Kick-Event-Message-Id': messageId,
      'Kick-Event-Message-Timestamp': timestamp,
      'Kick-Event-Signature': signature,
      'Kick-Event-Type': 'chat.message.sent',
      'Kick-Event-Version': '1',
      'Kick-Event-Subscription-Id': 'subscription-1',
      'Content-Type': 'application/json'
    }

    expect(await sendRequest(port, '/webhooks/kick/test-secret', body, headers)).toBe(204)
    expect(callback).toHaveBeenCalledTimes(1)
    expect(callback).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'chat.message.sent',
      eventVersion: '1',
      subscriptionId: 'subscription-1',
      payload: { message_id: 'msg-1', content: 'hola' }
    }))

    // Reintento at-least-once con el mismo ID: no se vuelve a procesar.
    expect(await sendRequest(port, '/webhooks/kick/test-secret', body, headers)).toBe(204)
    expect(callback).toHaveBeenCalledTimes(1)

    expect(
      await sendRequest(port, '/webhooks/kick/test-secret', body, {
        ...headers,
        'Kick-Event-Message-Id': 'event-2',
        'Kick-Event-Signature': Buffer.from('not-a-signature').toString('base64')
      })
    ).toBe(401)

    expect(await sendRequest(port, '/wrong-path', body, headers)).toBe(404)
  })
})

function sendRequest(
  port: number,
  path: string,
  body: string,
  headers: Record<string, string>
): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Length': Buffer.byteLength(body)
        }
      },
      (response) => {
        response.resume()
        response.on('end', () => resolve(response.statusCode ?? 0))
      }
    )
    req.on('error', reject)
    req.end(body)
  })
}
