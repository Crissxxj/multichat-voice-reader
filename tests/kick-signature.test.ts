import { generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  isFreshKickTimestamp,
  verifyKickSignature
} from '../src/main/services/kick/kick-signature'

describe('kick-signature', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
  const rawBody = Buffer.from('{"message_id":"msg-1","content":"hola"}')
  const messageId = 'event-1'
  const timestamp = new Date().toISOString()

  function signBody(body: Buffer): string {
    return sign(
      'RSA-SHA256',
      Buffer.concat([
        Buffer.from(`${messageId}.${timestamp}.`),
        body
      ]),
      privateKey
    ).toString('base64')
  }

  it('acepta una firma creada sobre los bytes exactos', () => {
    expect(
      verifyKickSignature(
        { messageId, timestamp, signature: signBody(rawBody), rawBody },
        publicKeyPem
      )
    ).toBe(true)
  })

  it('rechaza un body modificado', () => {
    const signature = signBody(rawBody)
    expect(
      verifyKickSignature(
        {
          messageId,
          timestamp,
          signature,
          rawBody: Buffer.from('{"message_id":"msg-1","content":"modificado"}')
        },
        publicKeyPem
      )
    ).toBe(false)
  })

  it('acepta timestamps recientes y rechaza timestamps antiguos', () => {
    expect(isFreshKickTimestamp(timestamp)).toBe(true)
    expect(isFreshKickTimestamp(new Date(Date.now() - 20 * 60_000).toISOString())).toBe(
      false
    )
  })
})
