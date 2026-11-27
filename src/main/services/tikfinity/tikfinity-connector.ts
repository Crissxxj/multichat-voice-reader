import type {
  NormalizedMessage,
  PlatformConnector,
  PlatformStatus
} from '@shared/types'
import { INITIAL_TIKTOK_STATUS } from '@shared/defaults'
import { logger } from '../../utils/logger'
import { normalizeTikFinityEvent } from './tikfinity-normalizer'

export const TIKFINITY_WEBSOCKET_URL = 'ws://127.0.0.1:21213/'
const MAX_PAYLOAD_LENGTH = 64 * 1024
const CONNECT_TIMEOUT_MS = 8_000

export interface TikFinityWebSocket {
  onopen: (() => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  close(): void
}

export type TikFinityWebSocketFactory = (url: string) => TikFinityWebSocket

const createWebSocket: TikFinityWebSocketFactory = (url) =>
  new globalThis.WebSocket(url) as unknown as TikFinityWebSocket

function unavailableError(): Error {
  return new Error(
    'No se pudo conectar con TikFinity Desktop en localhost:21213. Abre TikFinity y comprueba su conexión al LIVE.'
  )
}

export class TikFinityConnector implements PlatformConnector<void> {
  readonly platform = 'tiktok' as const
  private status: PlatformStatus = { ...INITIAL_TIKTOK_STATUS }
  private socket: TikFinityWebSocket | null = null
  private connectPromise: Promise<PlatformStatus> | null = null
  private rejectPending: ((error: Error) => void) | null = null
  private reconnectTimer: NodeJS.Timeout | null = null
  private reconnectAttempt = 0
  private attemptId = 0
  private shouldReconnect = false

  constructor(
    private readonly onMessage: (message: NormalizedMessage) => void,
    private readonly onStatus: (status: PlatformStatus) => void,
    private readonly createSocket: TikFinityWebSocketFactory = createWebSocket
  ) {}

  getStatus(): PlatformStatus {
    return { ...this.status }
  }

  async connect(): Promise<PlatformStatus> {
    if (this.status.state === 'connected') return this.getStatus()
    if (this.connectPromise) return this.connectPromise

    this.shouldReconnect = true
    this.clearReconnectTimer()
    this.connectPromise = this.openSocket()
    try {
      return await this.connectPromise
    } finally {
      this.connectPromise = null
    }
  }

  async disconnect(): Promise<PlatformStatus> {
    this.shouldReconnect = false
    this.attemptId += 1
    this.clearReconnectTimer()

    const rejectPending = this.rejectPending
    this.rejectPending = null
    rejectPending?.(new Error('La conexión con TikFinity fue cancelada.'))

    const socket = this.socket
    this.socket = null
    if (socket) this.closeSocket(socket)

    this.setStatus({
      ...INITIAL_TIKTOK_STATUS,
      detail: 'Desconectado de TikFinity.'
    })
    return this.getStatus()
  }

  private openSocket(): Promise<PlatformStatus> {
    const attemptId = ++this.attemptId
    this.setStatus({
      state: 'connecting',
      detail: 'Conectando con TikFinity Desktop…'
    })

    return new Promise<PlatformStatus>((resolve, reject) => {
      let socket: TikFinityWebSocket
      let opened = false
      let settled = false

      const timeout = setTimeout(() => {
        if (settled || attemptId !== this.attemptId) return
        settled = true
        this.rejectPending = null
        if (this.socket) this.closeSocket(this.socket)
        this.socket = null
        const error = unavailableError()
        this.scheduleReconnect('TikFinity no respondió a tiempo.')
        reject(error)
      }, CONNECT_TIMEOUT_MS)
      timeout.unref()

      this.rejectPending = (error) => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        reject(error)
      }

      const failBeforeOpen = (): void => {
        if (settled || attemptId !== this.attemptId) return
        settled = true
        clearTimeout(timeout)
        this.rejectPending = null
        if (this.socket) this.closeSocket(this.socket)
        this.socket = null
        this.scheduleReconnect('No se encontró el WebSocket local de TikFinity.')
        reject(unavailableError())
      }

      try {
        socket = this.createSocket(TIKFINITY_WEBSOCKET_URL)
        this.socket = socket
      } catch {
        failBeforeOpen()
        return
      }

      socket.onopen = () => {
        if (settled || attemptId !== this.attemptId) return
        settled = true
        opened = true
        clearTimeout(timeout)
        this.rejectPending = null
        this.reconnectAttempt = 0
        this.setStatus({
          state: 'connected',
          channel: 'TikFinity local',
          detail: 'Puente local conectado. TikFinity debe permanecer conectado al LIVE.'
        })
        resolve(this.getStatus())
      }

      socket.onmessage = (event) => {
        if (opened && attemptId === this.attemptId) this.handlePayload(event.data)
      }

      socket.onerror = () => {
        if (attemptId !== this.attemptId) return
        logger.warn('TikFinityConnector', 'Error en el WebSocket local')
        if (!opened) failBeforeOpen()
      }

      socket.onclose = () => {
        if (attemptId !== this.attemptId) return
        clearTimeout(timeout)
        this.socket = null
        if (!opened) {
          failBeforeOpen()
          return
        }
        if (this.shouldReconnect) {
          this.scheduleReconnect('Se cerró la conexión local con TikFinity.')
        }
      }
    })
  }

  private handlePayload(raw: unknown): void {
    if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > MAX_PAYLOAD_LENGTH) {
      logger.warn('TikFinityConnector', 'Se descartó un evento binario o demasiado grande')
      return
    }

    let message: NormalizedMessage | null
    try {
      message = normalizeTikFinityEvent(JSON.parse(raw))
    } catch {
      logger.warn('TikFinityConnector', 'Se descartó un evento JSON o chat no válido')
      return
    }
    if (!message) return

    this.setStatus({
      state: 'connected',
      detail: 'Recibiendo comentarios mediante TikFinity (fuente no oficial).',
      lastMessageAt: message.timestamp
    })
    this.onMessage(message)
  }

  private scheduleReconnect(reason: string): void {
    if (!this.shouldReconnect || this.reconnectTimer) return
    this.reconnectAttempt += 1
    const delay = Math.min(15_000, 1000 * 2 ** Math.min(this.reconnectAttempt - 1, 4))
    this.setStatus({
      state: 'error',
      detail: `${reason} Reintento automático en ${Math.ceil(delay / 1000)} s.`
    })
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (!this.shouldReconnect) return
      void this.connect().catch(() => undefined)
    }, delay)
    this.reconnectTimer.unref()
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
  }

  private closeSocket(socket: TikFinityWebSocket): void {
    socket.onopen = null
    socket.onclose = null
    socket.onerror = null
    socket.onmessage = null
    try {
      socket.close()
    } catch {
      // El socket ya puede estar cerrado.
    }
  }

  private setStatus(patch: Partial<PlatformStatus>): void {
    this.status = { ...this.status, ...patch }
    this.onStatus(this.getStatus())
  }
}
