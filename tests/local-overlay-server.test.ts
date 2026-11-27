import { describe, expect, it, afterEach } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import { LocalOverlayServer } from '../src/main/services/local-overlay-server'

describe('LocalOverlayServer', () => {
  const servers: LocalOverlayServer[] = []
  afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.stop()))
  })

  it('requiere token y renderiza mensajes como texto escapado', async () => {
    const server = new LocalOverlayServer(
      () => [
        {
          id: 'kick:1',
          platform: 'kick',
          userId: '1',
          username: '<img>',
          message: '<script>alert(1)</script>',
          timestamp: new Date().toISOString(),
          messageType: 'chat',
          badges: []
        }
      ],
      () => DEFAULT_SETTINGS,
      0
    )
    servers.push(server)
    await server.start()
    const url = new URL(server.getOverlayUrl())

    const unauthorized = await fetch(`${url.origin}/overlay`)
    expect(unauthorized.status).toBe(401)

    const overlay = await fetch(url)
    expect(overlay.status).toBe(200)
    expect(overlay.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(overlay.headers.get('content-security-policy')).toContain('img-src data:')
    const html = await overlay.text()
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain("username.textContent = message.username + ':'")
    expect(html).toContain('content.textContent = message.message')
    expect(html).not.toContain('innerHTML')
  })

  it('incluye distintivos SVG seguros y responsivos para las plataformas', async () => {
    const server = new LocalOverlayServer(
      () => [],
      () => DEFAULT_SETTINGS,
      0
    )
    servers.push(server)
    await server.start()

    const overlay = await fetch(server.getOverlayUrl())
    const html = await overlay.text()

    expect(html).toContain('const createPlatformBadge = (platform) =>')
    expect(html).toContain('document.createElementNS(svgNamespace, tagName)')
    expect(html).toContain("normalized === 'kick'")
    expect(html).toContain("normalized === 'tiktok'")
    expect(html).toContain("'#53fc18'")
    expect(html).toContain("'#25f4ee'")
    expect(html).toContain("'#fe2c55'")
    expect(html).toContain('font-size: var(--message-size, 24px)')
    expect(html).toContain('width: 1.2em; height: 1.2em')
    expect(html).toContain('platformName.textContent = message.platform')
    expect(html).not.toContain('innerHTML')
  })
})
