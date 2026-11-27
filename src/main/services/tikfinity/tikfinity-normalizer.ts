import { z } from 'zod'
import type { NormalizedMessage } from '@shared/types'

const IdentifierSchema = z.union([
  z.string().trim().min(1).max(100),
  z.number().int().nonnegative()
])

const TimestampSchema = z.union([
  z.string().trim().min(1).max(64),
  z.number().finite().nonnegative()
])

const OptionalTextSchema = z.string().trim().max(100).optional()

const ModernUserSchema = z.object({
  id: IdentifierSchema.optional(),
  userId: IdentifierSchema.optional(),
  displayId: OptionalTextSchema,
  uniqueId: OptionalTextSchema,
  nickname: OptionalTextSchema
}).passthrough()

const CommonSchema = z.object({
  msgId: IdentifierSchema.optional(),
  createTime: TimestampSchema.optional(),
  roomId: IdentifierSchema.optional()
}).passthrough()

const ModernChatDataSchema = z.object({
  content: z.string().trim().min(1).max(5000),
  user: ModernUserSchema.optional(),
  common: CommonSchema.optional(),
  msgId: IdentifierSchema.optional(),
  createTime: TimestampSchema.optional(),
  roomId: IdentifierSchema.optional()
}).passthrough()

const LegacyChatDataSchema = z.object({
  comment: z.string().trim().min(1).max(5000),
  uniqueId: OptionalTextSchema,
  nickname: OptionalTextSchema,
  userId: IdentifierSchema.optional(),
  user: ModernUserSchema.optional(),
  common: CommonSchema.optional(),
  msgId: IdentifierSchema.optional(),
  createTime: TimestampSchema.optional(),
  roomId: IdentifierSchema.optional(),
  isModerator: z.boolean().optional(),
  isSubscriber: z.boolean().optional(),
  isNewGifter: z.boolean().optional()
}).passthrough()

const TikFinityEnvelopeSchema = z.object({
  event: z.string().trim().min(1).max(100),
  data: z.unknown()
}).passthrough()

function identifier(value: string | number | undefined): string | null {
  return value === undefined ? null : String(value)
}

function firstText(...values: Array<string | undefined>): string | null {
  for (const value of values) {
    if (value) return value
  }
  return null
}

function timestamp(value: string | number | undefined): string {
  if (value !== undefined) {
    const raw = String(value)
    const numeric = Number(raw)
    const date = Number.isFinite(numeric) && numeric > 0
      ? new Date(numeric < 100_000_000_000 ? numeric * 1000 : numeric)
      : new Date(raw)
    if (!Number.isNaN(date.getTime())) return date.toISOString()
  }
  return new Date().toISOString()
}

/**
 * Convierte el contrato JSON documentado por TikFinity. Los eventos que no sean
 * chat se ignoran deliberadamente; los eventos chat malformados se rechazan.
 */
export function normalizeTikFinityEvent(input: unknown): NormalizedMessage | null {
  const envelope = TikFinityEnvelopeSchema.parse(input)
  if (envelope.event !== 'chat') return null

  const modern = ModernChatDataSchema.safeParse(envelope.data)
  if (modern.success) {
    const messageId = identifier(modern.data.common?.msgId ?? modern.data.msgId)
    if (!messageId) throw new Error('El evento de TikFinity no incluye msgId.')
    return {
      id: `tiktok:${messageId}`,
      platform: 'tiktok',
      userId: identifier(modern.data.user?.id ?? modern.data.user?.userId),
      username: firstText(
        modern.data.user?.displayId,
        modern.data.user?.uniqueId,
        modern.data.user?.nickname
      ) ?? 'Usuario de TikTok',
      message: modern.data.content,
      timestamp: timestamp(modern.data.common?.createTime ?? modern.data.createTime),
      messageType: 'chat',
      channelId: identifier(modern.data.common?.roomId ?? modern.data.roomId) ?? undefined,
      badges: []
    }
  }

  const legacy = LegacyChatDataSchema.parse(envelope.data)
  const messageId = identifier(legacy.msgId ?? legacy.common?.msgId)
  if (!messageId) throw new Error('El evento de TikFinity no incluye msgId.')
  const badges = [
    legacy.isModerator ? 'Moderador' : null,
    legacy.isSubscriber ? 'Suscriptor' : null,
    legacy.isNewGifter ? 'Nuevo regalador' : null
  ].filter((value): value is string => Boolean(value))

  return {
    id: `tiktok:${messageId}`,
    platform: 'tiktok',
    userId: identifier(legacy.userId ?? legacy.user?.id ?? legacy.user?.userId),
    username: firstText(
      legacy.uniqueId,
      legacy.user?.displayId,
      legacy.user?.uniqueId,
      legacy.nickname,
      legacy.user?.nickname
    ) ?? 'Usuario de TikTok',
    message: legacy.comment,
    timestamp: timestamp(legacy.createTime ?? legacy.common?.createTime),
    messageType: badges.length > 0 ? 'special' : 'chat',
    channelId: identifier(legacy.roomId ?? legacy.common?.roomId) ?? undefined,
    badges
  }
}
