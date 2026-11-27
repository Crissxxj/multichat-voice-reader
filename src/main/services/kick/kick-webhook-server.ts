import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { AddressInfo } from 'node:net'
import { KickApi } from './kick-api'
import { isFreshKickTimestamp, verifyKickSignature } from './kick-signature'
import { logger } from '../../utils/logger'

const MAX_BODY_BYTES = 1024 * 1024
const DEFAULT_PORT = 43190

export interface KickWebhookRequest {
  rawBody: Buffer
  eventType: string
  eventVersion: string
  messageId: string
  subscriptionId: string
  payload: unknown
}

export class KickWebhookServer {
  private server = createServer((request, response) => {
    void this.handle(request, response)
  })
  private port = DEFAULT_PORT
  private publicKey: string | null = null
  private readonly processedEventIds = new Set<string>()
  private readonly processedOrder: string[] = []

  constructor(
    private secretPath: string,
    private readonly api: KickApi,
    private readonly onEvent: (event: KickWebhookRequest) => void | Promise<void>,
    port = DEFAULT_PORT
  ) {
    this.port = port
    this.server.requestTimeout = 15_000
    this.server.headersTimeout = 10_000
    this.server.maxHeadersCount = 50
  }

  async start(): Promise<number> {
    if (this.server.listening) return this.port
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => reject(error)
      this.server.once('error', onError)
      this.server.listen(this.port, '127.0.0.1', () => {
        this.server.off('error', onError)
        resolve()
      })
    })
    this.port = (this.server.address() as AddressInfo).port
    logger.info('KickWebhook', `Webhook local escuchando en 127.0.0.1:${this.port}`)
    return this.port
  }

  async stop(): Promise<void> {
    if (!this.server.listening) return
    await new Promise<void>((resolve, reject) => {
      this.server.close((error) => (error ? reject(error) : resolve()))
    })
  }

  setSecretPath(secretPath: string): void {
    this.secretPath = secretPath
  }

  private async handle(
    request: IncomingMessage,
    response: ServerResponse
  ): Promise<void> {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')

    const requestPath = new URL(request.url ?? '/', 'http://127.0.0.1').pathname
    if (request.method === 'GET') {
      response.writeHead(
        requestPath === this.secretPath ? 204 : 404,
        requestPath === this.secretPath ? { 'X-MultiChat-Webhook': 'ready' } : undefined
      )
      response.end()
      return
    }

    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' })
      response.end()
      return
    }

    if (requestPath !== this.secretPath) {
      response.writeHead(404)
      response.end()
      return
    }

    let rawBody: Buffer
    try {
      rawBody = await this.readBody(request)
    } catch {
      response.writeHead(413)
      response.end()
      return
    }

    const messageId = this.header(request, 'kick-event-message-id')
    const timestamp = this.header(request, 'kick-event-message-timestamp')
    const signature = this.header(request, 'kick-event-signature')
    const eventType = this.header(request, 'kick-event-type')
    const eventVersion = this.header(request, 'kick-event-version')
    const subscriptionId = this.header(request, 'kick-event-subscription-id')

    if (
      !messageId ||
      !timestamp ||
      !signature ||
      !eventType ||
      !eventVersion ||
      !subscriptionId
    ) {
      response.writeHead(400)
      response.end()
      return
    }

    if (!isFreshKickTimestamp(timestamp)) {
      response.writeHead(401)
      response.end()
      return
    }

    if (this.processedEventIds.has(messageId)) {
      response.writeHead(204)
      response.end()
      return
    }

    let publicKey = this.publicKey
    if (!publicKey) {
      try {
        publicKey = await this.api.fetchPublicKey()
        this.publicKey = publicKey
      } catch {
        response.writeHead(503)
        response.end()
        return
      }
    }

    let verified = verifyKickSignature(
      { messageId, timestamp, signature, rawBody },
      publicKey
    )

    // La clave puede rotarse. Se vuelve a consultar una sola vez antes de rechazar.
    if (!verified) {
      try {
        publicKey = await this.api.fetchPublicKey()
        this.publicKey = publicKey
        verified = verifyKickSignature(
          { messageId, timestamp, signature, rawBody },
          publicKey
        )
      } catch {
        verified = false
      }
    }

    if (!verified) {
      logger.warn('KickWebhook', 'Se rechazó un webhook con firma no válida')
      response.writeHead(401)
      response.end()
      return
    }

    let payload: unknown
    try {
      payload = JSON.parse(rawBody.toString('utf8'))
    } catch {
      response.writeHead(400)
      response.end()
      return
    }

    this.rememberEvent(messageId)
    if (eventType === 'chat.message.sent') {
      await this.onEvent({
        rawBody,
        eventType,
        eventVersion,
        messageId,
        subscriptionId,
        payload
      })
    }

    response.writeHead(204)
    response.end()
  }

  private header(request: IncomingMessage, name: string): string {
    const value = request.headers[name]
    return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
  }

  private async readBody(request: IncomingMessage): Promise<Buffer> {
    const chunks: Buffer[] = []
    let total = 0
    for await (const chunk of request) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buffer.length
      if (total > MAX_BODY_BYTES) throw new Error('body too large')
      chunks.push(buffer)
    }
    return Buffer.concat(chunks)
  }

  private rememberEvent(messageId: string): void {
    this.processedEventIds.add(messageId)
    this.processedOrder.push(messageId)
    while (this.processedOrder.length > 2000) {
      const oldest = this.processedOrder.shift()
      if (oldest) this.processedEventIds.delete(oldest)
    }
  }
}
