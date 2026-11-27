import { describe, expect, it } from 'vitest'
import { normalizeKickChatEvent } from '../src/main/services/kick/kick-normalizer'

describe('kick-normalizer', () => {
  it('normaliza un evento de chat oficial', () => {
    const message = normalizeKickChatEvent({
      message_id: 'msg-1',
      content: 'Hola',
      created_at: '2026-01-01T12:00:00.000Z',
      broadcaster: {
        user_id: 10,
        username: 'streamer',
        channel_slug: 'channel'
      },
      sender: {
        user_id: 20,
        username: 'viewer',
        channel_slug: 'viewer-channel'
      }
    })

    expect(message).toMatchObject({
      id: 'kick:msg-1',
      platform: 'kick',
      userId: '20',
      username: 'viewer',
      message: 'Hola',
      messageType: 'chat',
      channelId: '10',
      channelName: 'channel'
    })
  })

  it('identifica respuestas', () => {
    const message = normalizeKickChatEvent({
      message_id: 'msg-2',
      content: 'Respuesta',
      created_at: '2026-01-01T12:00:00.000Z',
      broadcaster: { user_id: 10, username: 'streamer', channel_slug: 'channel' },
      sender: { user_id: 20, username: 'viewer' },
      replies_to: {
        message_id: 'msg-1',
        content: 'Original',
        sender: { user_id: 30, username: 'author' }
      }
    })

    expect(message.messageType).toBe('reply')
    expect(message.replyTo).toEqual({
      userId: '30',
      username: 'author',
      message: 'Original'
    })
  })

  it('identifica mensajes especiales por badges', () => {
    const message = normalizeKickChatEvent({
      message_id: 'msg-3',
      content: 'Moderado',
      created_at: '2026-01-01T12:00:00.000Z',
      broadcaster: { user_id: 10, username: 'streamer', channel_slug: 'channel' },
      sender: {
        user_id: 40,
        username: 'mod',
        identity: { badges: [{ text: 'Moderator', type: 'moderator' }] }
      }
    })

    expect(message.messageType).toBe('special')
    expect(message.badges).toEqual(['Moderator'])
  })

  it('rechaza payloads que no cumplen el contrato', () => {
    expect(() =>
      normalizeKickChatEvent({
        message_id: '',
        content: 'x',
        created_at: 'not-a-date'
      })
    ).toThrow()
  })
})
