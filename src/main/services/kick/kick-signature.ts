import { createVerify } from 'node:crypto'

export interface KickSignatureInput {
  messageId: string
  timestamp: string
  signature: string
  rawBody: Buffer
}

export function verifyKickSignature(
  input: KickSignatureInput,
  publicKeyPem: string
): boolean {
  try {
    const verifier = createVerify('RSA-SHA256')
    verifier.update(`${input.messageId}.${input.timestamp}.`)
    verifier.update(input.rawBody)
    verifier.end()
    return verifier.verify(publicKeyPem, Buffer.from(input.signature, 'base64'))
  } catch {
    return false
  }
}

export function isFreshKickTimestamp(timestamp: string, now = Date.now()): boolean {
  const parsed = Date.parse(timestamp)
  if (!Number.isFinite(parsed)) return false
  const difference = Math.abs(now - parsed)
  return difference <= 15 * 60 * 1000
}
