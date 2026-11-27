import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import type { NormalizedMessage } from '@shared/types'
import { MessagePipeline } from '../src/main/services/message-pipeline'

function message(id: string, content = 'hola'): NormalizedMessage {
  return {
    id: `kick:${id}`,
    platform: 'kick',
    userId: '10',
    username: 'viewer',
    message: content,
    timestamp: new Date().toISOString(),
    messageType: 'chat',
    badges: []
  }
}

describe('message-pipeline', () => {
  it('acepta mensajes nuevos y elimina duplicados por ID', () => {
    const accepted = vi.fn()
    const pipeline = new MessagePipeline(() => DEFAULT_SETTINGS.filters, accepted)
    expect(pipeline.ingest(message('1'))).toBe(true)
    expect(pipeline.ingest(message('1'))).toBe(false)
    expect(accepted).toHaveBeenCalledTimes(1)
    expect(pipeline.list()).toHaveLength(1)
  })

  it('evita leer mensajes repetidos dentro de la ventana configurada', () => {
    const accepted = vi.fn()
    const pipeline = new MessagePipeline(
      () => ({
        ...DEFAULT_SETTINGS.filters,
        avoidRepeatedMessages: true,
        duplicateWindowSeconds: 60
      }),
      accepted
    )
    pipeline.ingest(message('1', 'mismo texto'))
    pipeline.ingest(message('2', 'mismo texto'))
    expect(accepted).toHaveBeenCalledTimes(1)
  })

  it('no encola un mensaje bloqueado', () => {
    const accepted = vi.fn()
    const pipeline = new MessagePipeline(
      () => ({ ...DEFAULT_SETTINGS.filters, blockedWords: ['prohibido'] }),
      accepted
    )
    pipeline.ingest(message('1', 'esto está prohibido'))
    expect(accepted).not.toHaveBeenCalled()
  })

  it('conserva como máximo 200 mensajes recientes', () => {
    const pipeline = new MessagePipeline(() => DEFAULT_SETTINGS.filters, vi.fn())
    for (let index = 0; index < 250; index += 1) {
      pipeline.ingest(message(String(index)))
    }
    expect(pipeline.list()).toHaveLength(200)
    expect(pipeline.list()[0]?.id).toBe('kick:50')
  })
})
