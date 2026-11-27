import { z } from 'zod'
import type { NormalizedMessage } from '@shared/types'

const BadgeSchema = z
  .object({
    text: z.string().optional(),
    type: z.string().optional(),
    count: z.number().optional()
  })
  .passthrough()

const SenderSchema = z
  .object({
    is_anonymous: z.boolean().optional(),
    user_id: z.number().int().positive().nullable().optional(),
    username: z.string().nullable().optional(),
    channel_slug: z.string().nullable().optional(),
    identity: z
      .object({
        badges: z.array(BadgeSchema).max(100).optional()
      })
      .nullable()
      .optional()
  })
  .passthrough()

export const KickChatEventSchema = z
  .object({
    message_id: z.string().min(1).max(200),
    content: z.string().max(5000),
    created_at: z.string().datetime({ offset: true }),
    broadcaster: z
      .object({
        user_id: z.number().int().positive(),
        username: z.string().min(1).max(100),
        channel_slug: z.string().min(1).max(100)
      })
      .passthrough(),
    sender: SenderSchema.optional(),
    replies_to: z
      .object({
        message_id: z.string().min(1).max(200),
        content: z.string().max(5000),
        sender: z
          .object({
            user_id: z.number().int().positive().nullable().optional(),
            username: z.string().nullable().optional()
          })
          .passthrough()
          .optional()
      })
      .passthrough()
      .nullable()
      .optional()
  })
  .passthrough()

export type KickChatEvent = z.infer<typeof KickChatEventSchema>

export function normalizeKickChatEvent(input: unknown): NormalizedMessage {
  const event = KickChatEventSchema.parse(input)
  const sender = event.sender
  const badges = (sender?.identity?.badges ?? [])
    .map((badge) => badge.text?.trim() || badge.type?.trim())
    .filter((value): value is string => Boolean(value))

  const messageType = event.replies_to
    ? 'reply'
    : badges.length > 0
      ? 'special'
      : 'chat'

  const normalized: NormalizedMessage = {
    id: `kick:${event.message_id}`,
    platform: 'kick',
    userId: sender?.user_id ? String(sender.user_id) : null,
    username: sender?.username?.trim() || (sender?.is_anonymous ? 'Anónimo' : 'Usuario'),
    message: event.content,
    timestamp: event.created_at,
    messageType,
    badges
  }

  if (event.broadcaster) {
    normalized.channelId = String(event.broadcaster.user_id)
    normalized.channelName = event.broadcaster.channel_slug
  }

  if (event.replies_to) {
    normalized.replyTo = {
      userId: event.replies_to.sender?.user_id
        ? String(event.replies_to.sender.user_id)
        : null,
      username: event.replies_to.sender?.username?.trim() || 'Usuario',
      message: event.replies_to.content
    }
  }

  return normalized
}
