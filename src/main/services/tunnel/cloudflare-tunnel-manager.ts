import { spawn, type ChildProcessByStdio } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Readable } from 'node:stream'
import type { TunnelStatus } from '@shared/types'
import { logger } from '../../utils/logger'
import { requestTunnelHttps } from './tunnel-https-request'

export const CLOUDFLARED_VERSION = '2026.11.2'
export const CLOUDFLARED_DOWNLOAD_URL =
  `https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/cloudflared-windows-amd64.exe`

const CLOUDFLARED_SHA256 = '555b46c85582461d189cac30d14ad05480d612613801be9f110b8ce08c5b2113'
const CLOUDFLARED_SIZE = 55_470_800
const START_TIMEOUT_MS = 45_000
const READINESS_TIMEOUT_MS = 180_000
const READINESS_REQUEST_TIMEOUT_MS = 8_000
const READINESS_RETRY_DELAY_MS = 2_000
const DOWNLOAD_TIMEOUT_MS = 180_000

const INITIAL_STATUS: TunnelStatus = {
  state: 'stopped',
  detail: 'Túnel detenido. Inícialo cuando vayas a conectar Kick.',
  publicUrl: null,
  webhookUrl: null,
  version: null
}

function stripAnsi(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '')
}

export function extractQuickTunnelUrl(output: string): string | null {
  const candidates = stripAnsi(output).match(/https:\/\/[^\s"'<>]+/g) ?? []
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate.replace(/[),.;]+$/, ''))
      if (
        url.protocol === 'https:' &&
        url.hostname.endsWith('.trycloudflare.com') &&
        !url.username &&
        !url.password
      ) {
        return `https://${url.hostname}`
      }
    } catch {
      // cloudflared también escribe líneas informativas que no son URL.
    }
  }
  return null
}

export function buildPublicWebhookUrl(publicUrl: string, webhookPath: string): string {
  const base = new URL(publicUrl)
  if (base.protocol !== 'https:' || !base.hostname.endsWith('.trycloudflare.com')) {
    throw new Error('La URL pública del túnel no es válida.')
  }
  if (!webhookPath.startsWith('/webhooks/kick/')) {
    throw new Error('La ruta local del webhook no es válida.')
  }
  return new URL(webhookPath, base.origin).toString()
}

function localTunnelOrigin(localWebhookBaseUrl: string): string {
  const url = new URL(localWebhookBaseUrl)
  if (
    url.protocol !== 'http:' ||
    (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost')
  ) {
    throw new Error('El túnel solo puede apuntar al servidor local de MultiChat.')
  }
  return url.origin
}

export class CloudflareTunnelManager {
  private status: TunnelStatus = { ...INITIAL_STATUS }
  private child: ChildProcessByStdio<null, Readable, Readable> | null = null
  private startOperation: Promise<TunnelStatus> | null = null
  private downloadAbort: AbortController | null = null
  private stopRequested = false
  private intentionalStop = false

  constructor(
    private readonly toolsDirectory: string,
    private readonly getLocalWebhookBaseUrl: () => string,
    private readonly getWebhookPath: () => string,
    private readonly onStatus: (status: TunnelStatus) => void
  ) {}

  getStatus(): TunnelStatus {
    return { ...this.status }
  }

  async start(): Promise<TunnelStatus> {
    if (this.status.state === 'running') return this.getStatus()
    if (this.startOperation) return this.startOperation

    this.stopRequested = false
    this.intentionalStop = false
    const operation = this.startInternal()
    this.startOperation = operation
    try {
      return await operation
    } finally {
      if (this.startOperation === operation) this.startOperation = null
    }
  }

  async stop(): Promise<TunnelStatus> {
    this.stopRequested = true
    this.intentionalStop = true
    this.downloadAbort?.abort()
    await this.terminateChild()
    this.setStatus({ ...INITIAL_STATUS })
    return this.getStatus()
  }

  private async startInternal(): Promise<TunnelStatus> {
    try {
      await this.terminateChild()
      const executable = await this.ensureExecutable()
      if (this.stopRequested) return this.getStatus()

      this.setStatus({
        state: 'starting',
        detail: 'Creando una dirección HTTPS temporal con Cloudflare…',
        publicUrl: null,
        webhookUrl: null,
        version: CLOUDFLARED_VERSION
      })
      const publicUrl = await this.launchAndWait(executable)
      if (!this.child) throw new Error('Cloudflare Tunnel se detuvo justo después de iniciarse.')
      const webhookUrl = buildPublicWebhookUrl(publicUrl, this.getWebhookPath())
      this.setStatus({
        state: 'starting',
        detail: 'Comprobando la conexión HTTPS. La publicación DNS inicial puede tardar hasta 3 minutos…',
        publicUrl: null,
        webhookUrl: null,
        version: CLOUDFLARED_VERSION
      })
      await this.waitUntilReady(webhookUrl)
      this.setStatus({
        state: 'running',
        detail: 'Túnel activo. Copia la URL completa en la configuración de webhooks de Kick.',
        publicUrl,
        webhookUrl,
        version: CLOUDFLARED_VERSION
      })
      return this.getStatus()
    } catch (error) {
      await this.terminateChild()
      if (this.stopRequested) {
        this.setStatus({ ...INITIAL_STATUS })
        return this.getStatus()
      }
      const detail = error instanceof Error && error.message
        ? error.message
        : 'No se pudo iniciar Cloudflare Tunnel.'
      this.setStatus({
        state: 'error',
        detail,
        publicUrl: null,
        webhookUrl: null,
        version: CLOUDFLARED_VERSION
      })
      throw new Error(detail)
    }
  }

  private async ensureExecutable(): Promise<string> {
    if (process.platform !== 'win32' || process.arch !== 'x64') {
      throw new Error('El túnel automático está disponible en Windows x64.')
    }

    await mkdir(this.toolsDirectory, { recursive: true })
    const executable = join(this.toolsDirectory, `cloudflared-${CLOUDFLARED_VERSION}.exe`)
    if (await this.isExecutableValid(executable)) return executable

    this.setStatus({
      state: 'downloading',
      detail: 'Descargando Cloudflare Tunnel oficial (solo la primera vez)…',
      publicUrl: null,
      webhookUrl: null,
      version: CLOUDFLARED_VERSION
    })
    this.downloadAbort = new AbortController()
    const timeout = setTimeout(() => this.downloadAbort?.abort(), DOWNLOAD_TIMEOUT_MS)
    const temporary = join(this.toolsDirectory, `cloudflared-${randomUUID()}.download`)

    try {
      const response = await fetch(CLOUDFLARED_DOWNLOAD_URL, {
        redirect: 'follow',
        signal: this.downloadAbort.signal,
        headers: { 'User-Agent': 'MultiChat-Voice-Reader' }
      })
      if (!response.ok) {
        throw new Error(`Cloudflare respondió con HTTP ${response.status} al descargar el túnel.`)
      }
      const contentLength = Number(response.headers.get('content-length') ?? 0)
      if (contentLength > CLOUDFLARED_SIZE) {
        throw new Error('La descarga de Cloudflare supera el tamaño esperado.')
      }
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length !== CLOUDFLARED_SIZE) {
        throw new Error('La descarga de Cloudflare está incompleta o tiene un tamaño inesperado.')
      }
      const digest = createHash('sha256').update(bytes).digest('hex')
      if (digest !== CLOUDFLARED_SHA256) {
        throw new Error('La verificación SHA-256 de Cloudflare no coincide. No se ejecutará el archivo.')
      }
      await writeFile(temporary, bytes, { mode: 0o700 })
      await rm(executable, { force: true })
      await rename(temporary, executable)
      return executable
    } catch (error) {
      if (this.stopRequested) throw new Error('Inicio del túnel cancelado.')
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('La descarga de Cloudflare excedió el tiempo de espera. Revisa tu conexión.')
      }
      throw error
    } finally {
      clearTimeout(timeout)
      this.downloadAbort = null
      await rm(temporary, { force: true }).catch(() => undefined)
    }
  }

  private async isExecutableValid(executable: string): Promise<boolean> {
    try {
      const metadata = await stat(executable)
      if (!metadata.isFile() || metadata.size !== CLOUDFLARED_SIZE) return false
      const bytes = await readFile(executable)
      return createHash('sha256').update(bytes).digest('hex') === CLOUDFLARED_SHA256
    } catch {
      return false
    }
  }

  private launchAndWait(executable: string): Promise<string> {
    return new Promise((resolve, reject) => {
      let settled = false
      let output = ''
      const child = spawn(
        executable,
        ['tunnel', '--no-autoupdate', '--url', localTunnelOrigin(this.getLocalWebhookBaseUrl())],
        { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
      )
      this.child = child

      const timeout = setTimeout(() => {
        fail(new Error('Cloudflare tardó demasiado en crear el túnel. Inténtalo de nuevo.'))
      }, START_TIMEOUT_MS)

      const succeed = (publicUrl: string): void => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        resolve(publicUrl)
      }
      const fail = (error: Error): void => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        reject(error)
      }
      const consume = (chunk: Buffer): void => {
        const text = chunk.toString('utf8')
        if (text.trim()) logger.info('CloudflareTunnel', text.trim().slice(-4000))
        output = `${output.slice(-16_384)}${text}`
        const publicUrl = extractQuickTunnelUrl(output)
        if (publicUrl) succeed(publicUrl)
      }

      child.stdout.on('data', consume)
      child.stderr.on('data', consume)
      child.once('error', () => {
        fail(new Error('Windows no pudo ejecutar Cloudflare Tunnel.'))
      })
      child.on('close', (code) => {
        if (this.child === child) this.child = null
        if (!settled) {
          fail(new Error(`Cloudflare Tunnel se cerró antes de estar listo (código ${code ?? 'desconocido'}).`))
          return
        }
        if (!this.intentionalStop) {
          logger.warn('CloudflareTunnel', `El túnel se cerró con código ${code ?? 'desconocido'}`)
          this.setStatus({
            state: 'error',
            detail: 'El túnel se detuvo. Inícialo de nuevo y actualiza la URL en Kick si cambia.',
            publicUrl: null,
            webhookUrl: null,
            version: CLOUDFLARED_VERSION
          })
        }
      })
    })
  }

  private async waitUntilReady(webhookUrl: string): Promise<void> {
    const deadline = Date.now() + READINESS_TIMEOUT_MS
    let lastDetail = 'sin respuesta'

    while (Date.now() < deadline) {
      if (this.stopRequested) throw new Error('Inicio del túnel cancelado.')
      if (!this.child) throw new Error('Cloudflare Tunnel se detuvo durante la comprobación.')

      try {
        const response = await requestTunnelHttps(webhookUrl, {
          timeoutMs: READINESS_REQUEST_TIMEOUT_MS
        })
        if (response.status === 204 && response.webhookReady) return
        lastDetail = `HTTP ${response.status}`
      } catch (error) {
        lastDetail = error instanceof Error && error.cause instanceof Error
          ? error.cause.message
          : error instanceof Error ? error.message : 'error de red'
      }

      const remaining = deadline - Date.now()
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(READINESS_RETRY_DELAY_MS, remaining)))
      }
    }

    throw new Error(
      `Cloudflare creó una URL, pero no consiguió conectar con MultiChat (${lastDetail}). ` +
      'Quick Tunnel puede fallar temporalmente; inténtalo de nuevo o usa un túnel HTTPS manual.'
    )
  }

  private async terminateChild(): Promise<void> {
    const child = this.child
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      if (this.child === child) this.child = null
      return
    }

    await new Promise<void>((resolve) => {
      let resolved = false
      const finish = (): void => {
        if (resolved) return
        resolved = true
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(finish, 5_000)
      child.once('close', finish)
      try {
        child.kill()
      } catch {
        finish()
      }
    })
    if (this.child === child) this.child = null
  }

  private setStatus(status: TunnelStatus): void {
    this.status = status
    this.onStatus(this.getStatus())
  }
}
