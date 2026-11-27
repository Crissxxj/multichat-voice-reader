import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  TIKFINITY_WEBSOCKET_URL,
  TikFinityConnector,
  type TikFinityWebSocket
} from '../src/main/services/tikfinity/tikfinity-connector'

class FakeWebSocket implements TikFinityWebSocket {
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  readonly close = vi.fn()

  open(): void { this.onopen?.() }
  fail(): void { this.onerror?.() }
  send(data: unknown): void { this.onmessage?.({ data }) }
}

function setup() {
  const sockets: FakeWebSocket[] = []
  const onMessage = vi.fn()
  const onStatus = vi.fn()
  const connector = new TikFinityConnector(onMessage, onStatus, (url) => {
    expect(url).toBe(TIKFINITY_WEBSOCKET_URL)
    const socket = new FakeWebSocket()
    sockets.push(socket)
    return socket
  })
  return { connector, sockets, onMessage, onStatus }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('tikfinity-connector', () => {
  it('no se marca conectado hasta que abre el WebSocket local', async () => {
    const { connector, sockets } = setup()
    const pending = connector.connect()
    expect(connector.getStatus().state).toBe('connecting')
    expect(sockets).toHaveLength(1)
    sockets[0]?.open()
    await expect(pending).resolves.toMatchObject({ state: 'connected' })
    expect(connector.getStatus().detail).toContain('TikFinity debe permanecer')
    await connector.disconnect()
  })

  it('normaliza chat, ignora otros eventos y descarta payloads inválidos', async () => {
    const { connector, sockets, onMessage } = setup()
    const pending = connector.connect()
    sockets[0]?.open()
    await pending

    sockets[0]?.send(JSON.stringify({ event: 'gift', data: { giftId: 1 } }))
    sockets[0]?.send('{json incorrecto')
    sockets[0]?.send('x'.repeat(70_000))
    expect(onMessage).not.toHaveBeenCalled()

    sockets[0]?.send(JSON.stringify({
      event: 'chat',
      data: {
        content: 'Mensaje real del puente',
        user: { id: '7', displayId: 'viewer' },
        common: { msgId: '100', createTime: '1767268800000' }
      }
    }))
    expect(onMessage).toHaveBeenCalledTimes(1)
    expect(onMessage.mock.calls[0]?.[0]).toMatchObject({
      id: 'tiktok:100',
      platform: 'tiktok',
      message: 'Mensaje real del puente'
    })
    expect(connector.getStatus().lastMessageAt).toBe('2026-01-01T12:00:00.000Z')
    await connector.disconnect()
  })

  it('informa de un error honesto si TikFinity no está disponible', async () => {
    const { connector, sockets } = setup()
    const pending = connector.connect()
    sockets[0]?.fail()
    await expect(pending).rejects.toThrow('No se pudo conectar con TikFinity Desktop')
    expect(connector.getStatus().state).toBe('error')
    expect(connector.getStatus().detail).toContain('Reintento automático')
    await connector.disconnect()
    expect(connector.getStatus().state).toBe('disconnected')
  })

  it('reconecta tras un cierre y se detiene al desconectar manualmente', async () => {
    vi.useFakeTimers()
    const { connector, sockets } = setup()
    const pending = connector.connect()
    sockets[0]?.open()
    await pending

    sockets[0]?.onclose?.()
    expect(connector.getStatus().state).toBe('error')
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets).toHaveLength(2)
    sockets[1]?.open()
    await vi.advanceTimersByTimeAsync(0)
    expect(connector.getStatus().state).toBe('connected')

    await connector.disconnect()
    sockets[1]?.onclose?.()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(sockets).toHaveLength(2)
    expect(connector.getStatus().state).toBe('disconnected')
  })
})
