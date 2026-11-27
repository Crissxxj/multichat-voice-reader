import { z } from 'zod'

export const VoiceSettingsSchema = z.object({
  provider: z.enum(['windows-onecore', 'windows-sapi', 'azure', 'openai']),
  voiceId: z.string().max(120),
  language: z.string().max(20),
  speed: z.number().min(0.5).max(2),
  volume: z.number().min(0).max(1),
  outputDeviceId: z.string().max(500),
  outputDeviceLabel: z.string().max(200),
  outputMode: z.enum(['private', 'broadcast']),
  azureRegion: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(50).default('westeurope')
})

export const FilterSettingsSchema = z.object({
  ignoredUsers: z.array(z.string().trim().min(1).max(100)).max(500),
  blockedWords: z.array(z.string().trim().min(1).max(200)).max(500),
  maxInputLength: z.number().int().min(20).max(500),
  maxSpeechLength: z.number().int().min(20).max(1000),
  readLinks: z.boolean(),
  readEmojis: z.boolean(),
  avoidRepeatedMessages: z.boolean(),
  duplicateWindowSeconds: z.number().int().min(1).max(3600),
  priorityUsers: z.array(z.string().trim().min(1).max(100)).max(500)
})

export const OverlaySettingsSchema = z.object({
  fontFamily: z.string().trim().min(1).max(200),
  fontSize: z.number().int().min(10).max(96),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  backgroundOpacity: z.number().min(0).max(1),
  maxMessages: z.number().int().min(1).max(50),
  showUsername: z.boolean(),
  showPlatform: z.boolean()
})

export const KickSettingsSchema = z.object({
  channelSlug: z.string().trim().max(100),
  clientId: z.string().trim().max(300),
  broadcasterUserId: z.number().int().positive().nullable()
})

export const SetupSettingsSchema = z.object({
  completed: z.boolean()
})

export const AppSettingsSchema = z.object({
  voice: VoiceSettingsSchema,
  filters: FilterSettingsSchema,
  overlay: OverlaySettingsSchema,
  kick: KickSettingsSchema,
  setup: SetupSettingsSchema.default({ completed: false })
})

export const KickConnectRequestSchema = z.object({
  channelSlug: z
    .string()
    .trim()
    .min(1, 'Indica un canal de Kick')
    .max(100)
    .regex(/^[a-zA-Z0-9_-]+$/, 'El slug del canal contiene caracteres no válidos'),
  clientId: z.string().trim().min(1, 'Indica el Client ID de Kick').max(300),
  clientSecret: z.string().trim().max(1000)
})

export const SettingsPatchSchema = z
  .object({
    voice: VoiceSettingsSchema.partial(),
    filters: FilterSettingsSchema.partial(),
    overlay: OverlaySettingsSchema.partial(),
    kick: KickSettingsSchema.partial(),
    setup: SetupSettingsSchema.partial()
  })
  .partial()

export type SettingsPatch = z.infer<typeof SettingsPatchSchema>
