import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type {
  AppSettings,
  NormalizedMessage,
  ServerInfo
} from '@shared/types'

const DEFAULT_PORT = 43191

function secureTokenEquals(received: string, expected: string): boolean {
  const receivedBuffer = Buffer.from(received)
  const expectedBuffer = Buffer.from(expected)
  if (receivedBuffer.length !== expectedBuffer.length) return false
  return timingSafeEqual(receivedBuffer, expectedBuffer)
}

function escapeHtmlAttribute(value: string): string {
  const entity = (name: string): string => String.fromCharCode(38) + name
  return value
    .replace(/&/g, () => entity('amp;'))
    .replace(/"/g, () => entity('quot;'))
    .replace(/</g, () => entity('lt;'))
    .replace(/>/g, () => entity('gt;'))
}

export class LocalOverlayServer {
  private server = createServer((request, response) => {
    void this.handle(request, response)
  })
  private port = DEFAULT_PORT
  private token = randomBytes(32).toString('base64url')
  private readonly nonce = randomBytes(18).toString('base64')

  constructor(
    private readonly getMessages: () => NormalizedMessage[],
    private readonly getSettings: () => AppSettings,
    port = DEFAULT_PORT
  ) {
    this.port = port
    this.server.requestTimeout = 10_000
    this.server.headersTimeout = 8_000
    this.server.maxHeadersCount = 40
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
    return this.port
  }

  async stop(): Promise<void> {
    if (!this.server.listening) return
    await new Promise<void>((resolve, reject) => {
      this.server.close((error) => (error ? reject(error) : resolve()))
    })
  }

  rotateToken(): string {
    this.token = randomBytes(32).toString('base64url')
    return this.token
  }

  getOverlayUrl(): string {
    return `http://127.0.0.1:${this.port}/overlay?token=${encodeURIComponent(this.token)}`
  }

  getServerInfo(webhookPort: number, webhookPath: string): ServerInfo {
    return {
      port: this.port,
      webhookPort,
      localBaseUrl: `http://127.0.0.1:${this.port}`,
      webhookPath,
      overlayUrl: this.getOverlayUrl()
    }
  }

  private async handle(
    request: IncomingMessage,
    response: ServerResponse
  ): Promise<void> {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')

    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' })
      response.end()
      return
    }

    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/health') {
      this.sendJson(response, 200, { ok: true })
      return
    }

    const token = url.searchParams.get('token') ?? ''
    if (!secureTokenEquals(token, this.token)) {
      this.sendJson(response, 401, { error: 'Token no válido' })
      return
    }

    if (url.pathname === '/overlay') {
      this.sendHtml(response, this.createOverlayHtml())
      return
    }

    if (url.pathname === '/api/overlay/state') {
      this.sendJson(response, 200, {
        messages: this.getMessages(),
        settings: this.getSettings().overlay
      })
      return
    }

    this.sendJson(response, 404, { error: 'Ruta no encontrada' })
  }

  private createOverlayHtml(): string {
    const settings = this.getSettings().overlay
    const token = escapeHtmlAttribute(this.token)
    const nonce = escapeHtmlAttribute(this.nonce)
    const initialFont = escapeHtmlAttribute(settings.fontFamily)
    const initialSize = String(settings.fontSize)
    const initialColor = escapeHtmlAttribute(settings.textColor)
    const initialBackground = escapeHtmlAttribute(settings.backgroundColor)
    const initialOpacity = String(settings.backgroundOpacity)

    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>MultiChat Overlay</title>
  <style nonce="${nonce}">
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: transparent; }
    body { display: flex; flex-direction: column; justify-content: flex-end; font-family: ${initialFont}; }
    #messages { display: flex; flex-direction: column; gap: 8px; padding: 18px; }
    .message { width: fit-content; max-width: 92%; padding: 9px 14px; border-radius: 9px; color: ${initialColor}; background: rgba(2, 6, 23, ${initialOpacity}); box-shadow: 0 3px 14px rgba(0,0,0,.24); font-size: var(--message-size, ${initialSize}px); line-height: 1.35; overflow-wrap: anywhere; }
    .username { font-weight: 700; margin-right: 8px; }
    .platform { display: inline-flex; align-items: center; gap: .35em; opacity: .78; font-size: .78em; margin-right: 7px; text-transform: uppercase; vertical-align: -.15em; }
    .platform-badge { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 1.2em; width: 1.2em; height: 1.2em; }
    .platform-icon { display: block; width: 100%; height: 100%; overflow: visible; }
    .platform-initial { border-radius: .22em; color: #fff; background: rgba(255,255,255,.18); font-size: .85em; font-weight: 800; line-height: 1; }
  </style>
</head>
<body>
  <main id="messages" aria-live="polite"></main>
  <script nonce="${nonce}">
    (() => {
      const root = document.getElementById('messages');
      const stateUrl = '/api/overlay/state?token=${token}';
      const toRgba = (hex, alpha) => {
        const clean = String(hex).replace('#', '');
        if (!/^[0-9a-f]{6}$/i.test(clean)) return 'rgba(2, 6, 23, ' + alpha + ')';
        const number = Number.parseInt(clean, 16);
        const red = (number >> 16) & 255;
        const green = (number >> 8) & 255;
        const blue = number & 255;
        return 'rgba(' + red + ', ' + green + ', ' + blue + ', ' + alpha + ')';
      };
      const applySettings = (settings) => {
        document.body.style.fontFamily = settings.fontFamily;
        document.documentElement.style.setProperty('--message-size', settings.fontSize + 'px');
        document.documentElement.style.setProperty('--message-color', settings.textColor);
        document.documentElement.style.setProperty('--message-bg', settings.backgroundColor);
        document.documentElement.style.setProperty('--message-opacity', String(settings.backgroundOpacity));
        root.style.fontSize = settings.fontSize + 'px';
        root.style.color = settings.textColor;
      };
      const svgNamespace = 'http://www.w3.org/2000/svg';
      const createSvgElement = (tagName, attributes) => {
        const element = document.createElementNS(svgNamespace, tagName);
        for (const [name, value] of Object.entries(attributes)) {
          element.setAttribute(name, value);
        }
        return element;
      };
      const appendSvgPath = (icon, data, fill, transform) => {
        const attributes = { d: data, fill };
        if (transform) attributes.transform = transform;
        icon.appendChild(createSvgElement('path', attributes));
      };
      const createPlatformBadge = (platform) => {
        const badge = document.createElement('span');
        badge.className = 'platform-badge';
        badge.setAttribute('aria-hidden', 'true');
        const normalized = String(platform).toLowerCase();
        if (normalized === 'kick' || normalized === 'tiktok') {
          const icon = createSvgElement('svg', {
            viewBox: '0 0 24 24',
            class: 'platform-icon',
            focusable: 'false'
          });
          if (normalized === 'kick') {
            appendSvgPath(icon, 'M1.333 0h5.334v5.333h2.666V2.667h2.667V0h5.333v5.333h-2.666v2.667h-2.667v2.667h2.667v2.666h2.666V24H12v-2.667H9.333v-2.666H6.667V24H1.333V0', '#53fc18');
          } else {
            const note = 'M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.49c-1.39.17-2.73.11-4.1-.61-1.1-.58-2.08-1.35-2.95-2.24-.01 2.79.01 5.58-.01 8.36-.03 1.72-.59 3.48-1.76 4.79-1.23 1.38-2.99 2.14-4.83 2.35-1.79.21-3.67-.24-5.16-1.37-1.48-1.12-2.36-2.86-2.54-4.66-.18-1.85.42-3.77 1.78-5.1 1.35-1.34 3.29-1.96 5.18-1.8.49.03.99.09 1.48.17v4.59c-.5-.18-1.03-.29-1.57-.3-1.01-.02-2.06.35-2.77 1.13-.71.77-1.02 1.92-.78 2.97.24 1.06 1.04 1.96 2.08 2.33 1.05.38 2.3.24 3.24-.37.95-.62 1.49-1.75 1.47-2.89C12.54 11.13 12.52 5.57 12.53.02';
            appendSvgPath(icon, note, '#25f4ee', 'translate(-0.45 -0.35)');
            appendSvgPath(icon, note, '#fe2c55', 'translate(0.45 0.35)');
            appendSvgPath(icon, note, '#ffffff');
          }
          badge.appendChild(icon);
          return badge;
        }
        badge.classList.add('platform-initial');
        badge.textContent = String(platform).trim().charAt(0).toUpperCase() || '?';
        return badge;
      };
      const render = (messages, settings) => {
        applySettings(settings);
        root.replaceChildren();
        const visible = messages.slice(-settings.maxMessages);
        for (const message of visible) {
          const item = document.createElement('div');
          item.className = 'message';
          item.style.background = toRgba(settings.backgroundColor, settings.backgroundOpacity);
          item.style.opacity = '1';
          if (settings.showPlatform) {
            const platform = document.createElement('span');
            platform.className = 'platform';
            platform.appendChild(createPlatformBadge(message.platform));
            const platformName = document.createElement('span');
            platformName.className = 'platform-name';
            platformName.textContent = message.platform;
            platform.appendChild(platformName);
            item.appendChild(platform);
          }
          if (settings.showUsername) {
            const username = document.createElement('span');
            username.className = 'username';
            username.textContent = message.username + ':';
            item.appendChild(username);
          }
          const content = document.createElement('span');
          content.textContent = message.message;
          item.appendChild(content);
          root.appendChild(item);
        }
      };
      const refresh = async () => {
        try {
          const response = await fetch(stateUrl, { cache: 'no-store' });
          if (!response.ok) return;
          const state = await response.json();
          render(state.messages, state.settings);
        } catch (_) {
          // OBS reintentará en la siguiente actualización.
        }
      };
      window.setInterval(refresh, 500);
      refresh();
    })();
  </script>
</body>
</html>`
  }

  private sendJson(
    response: ServerResponse,
    status: number,
    payload: unknown
  ): void {
    const body = JSON.stringify(payload)
    response.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body)
    })
    response.end(body)
  }

  private sendHtml(response: ServerResponse, html: string): void {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${this.nonce}'; style-src 'nonce-${this.nonce}' 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors *`,
      'Content-Length': Buffer.byteLength(html)
    })
    response.end(html)
  }
}
