import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CloudflareTunnelManager } from '../src/main/services/tunnel/cloudflare-tunnel-manager'
import { requestTunnelHttps } from '../src/main/services/tunnel/tunnel-https-request'

describe('Cloudflare Tunnel live', () => {
  it.runIf(process.env.MCVR_LIVE_TUNNEL_TEST === '1')(
    'descarga, verifica y expone un webhook local mediante HTTPS real',
    async () => {
      const directory = await mkdtemp(join(process.cwd(), '.tunnel-smoke-'))
      const server = createServer((request, response) => {
        if (request.method === 'GET' && request.url === '/webhooks/kick/prueba-live') {
          response.writeHead(204, { 'X-MultiChat-Webhook': 'ready' })
          response.end()
          return
        }
        response.writeHead(200, { 'Content-Type': 'text/plain' })
        response.end('cloudflare-ok')
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      const port = (server.address() as AddressInfo).port
      const manager = new CloudflareTunnelManager(
        directory,
        () => `http://127.0.0.1:${port}`,
        () => '/webhooks/kick/prueba-live',
        () => undefined
      )

      try {
        const status = await manager.start()
        expect(status.state).toBe('running')
        expect(status.webhookUrl).toMatch(/^https:\/\/.+\.trycloudflare\.com\/webhooks\/kick\/prueba-live$/)

        const response = await requestTunnelHttps(status.webhookUrl!, {
          method: 'POST',
          timeoutMs: 20_000
        })
        expect(response.status).toBe(200)
      } finally {
        await manager.stop()
        await new Promise<void>((resolve, reject) =>
          server.close((error) => error ? reject(error) : resolve())
        )
        await rm(directory, { recursive: true, force: true })
      }
    },
    240_000
  )
})
