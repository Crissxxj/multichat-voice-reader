import { describe, expect, it } from 'vitest'
import { normalizeTikFinityEvent } from '../src/main/services/tikfinity/tikfinity-normalizer'

describe('tikfinity-normalizer', () => {
  it('normaliza el formato actual documentado por TikTok-Live-Connector', () => {
    const message = normalizeTikFinityEvent({
      event: 'chat',
      data: {
        content: 'Hola desde TikTok',
        user: { id: '42', displayId: 'viewer', nickname: 'Viewer' },
        common: { msgId: '9001', createTime: '1767268800000', roomId: '77' }
      }
    })

    expect(message).toMatchObject({
      id: 'tiktok:9001',
      platform: 'tiktok',
      userId: '42',
      username: 'viewer',
      message: 'Hola desde TikTok',
      timestamp: '2026-01-01T12:00:00.000Z',
      messageType: 'chat',
      channelId: '77'
    })
  })

  it('admite el formato plano anterior utilizado por TikFinity', () => {
    const message = normalizeTikFinityEvent({
      event: 'chat',
      data: {
        comment: 'Formato anterior',
        uniqueId: 'legacy-viewer',
        userId: '43',
        msgId: '9002',
        createTime: '1767268800',
        isModerator: true,
        isSubscriber: true
      }
    })

    expect(message).toMatchObject({
      id: 'tiktok:9002',
      userId: '43',
      username: 'legacy-viewer',
      message: 'Formato anterior',
      timestamp: '2026-01-01T12:00:00.000Z',
      messageType: 'special',
      badges: ['Moderador', 'Suscriptor']
    })
  })

  it('admite el ejemplo híbrido del README con comment y user anidado', () => {
    const message = normalizeTikFinityEvent({
      event: 'chat',
      data: {
        comment: 'Ejemplo documentado',
        user: { id: '44', uniqueId: 'readme-viewer', nickname: 'README Viewer' },
        common: { msgId: '9003', createTime: '1767268800000', roomId: '78' }
      }
    })

    expect(message).toMatchObject({
      id: 'tiktok:9003',
      userId: '44',
      username: 'readme-viewer',
      message: 'Ejemplo documentado',
      timestamp: '2026-01-01T12:00:00.000Z',
      channelId: '78'
    })
  })

  it('ignora regalos, seguidores y otros eventos que no sean chat', () => {
    expect(normalizeTikFinityEvent({ event: 'gift', data: { value: 1 } })).toBeNull()
    expect(normalizeTikFinityEvent({ event: 'follow', data: {} })).toBeNull()
    expect(normalizeTikFinityEvent({ event: 'like', data: {} })).toBeNull()
  })

  it('rechaza chat sin identificador o sin texto', () => {
    expect(() => normalizeTikFinityEvent({
      event: 'chat',
      data: { comment: 'Sin id', uniqueId: 'viewer' }
    })).toThrow()
    expect(() => normalizeTikFinityEvent({
      event: 'chat',
      data: { comment: '   ', msgId: '1' }
    })).toThrow()
  })
})
