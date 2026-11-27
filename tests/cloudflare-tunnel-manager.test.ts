import { describe, expect, it } from 'vitest'
import {
  buildPublicWebhookUrl,
  extractQuickTunnelUrl
} from '../src/main/services/tunnel/cloudflare-tunnel-manager'

describe('CloudflareTunnelManager helpers', () => {
  it('extrae una URL HTTPS oficial de los registros con códigos ANSI', () => {
    const output = '\u001b[32mINF\u001b[0m | https://orange-moon-1234.trycloudflare.com |'
    expect(extractQuickTunnelUrl(output)).toBe('https://orange-moon-1234.trycloudflare.com')
  })

  it('extrae la URL aunque llegue dividida entre dos fragmentos', () => {
    const first = 'INF https://quiet-'
    const combined = `${first}river-42.trycloudflare.com\n`
    expect(extractQuickTunnelUrl(combined)).toBe('https://quiet-river-42.trycloudflare.com')
  })

  it('no acepta dominios que imitan trycloudflare.com', () => {
    expect(extractQuickTunnelUrl('https://trycloudflare.com.example.org/path')).toBeNull()
    expect(extractQuickTunnelUrl('http://demo.trycloudflare.com')).toBeNull()
    expect(extractQuickTunnelUrl('https://user:pass@demo.trycloudflare.com')).toBeNull()
  })

  it('conserva la ruta secreta completa del webhook', () => {
    expect(
      buildPublicWebhookUrl(
        'https://orange-moon-1234.trycloudflare.com',
        '/webhooks/kick/ruta-secreta'
      )
    ).toBe('https://orange-moon-1234.trycloudflare.com/webhooks/kick/ruta-secreta')
  })

  it('rechaza rutas o dominios no previstos', () => {
    expect(() => buildPublicWebhookUrl('https://example.com', '/webhooks/kick/ruta')).toThrow()
    expect(() =>
      buildPublicWebhookUrl('https://demo.trycloudflare.com', '/overlay')
    ).toThrow()
  })
})
