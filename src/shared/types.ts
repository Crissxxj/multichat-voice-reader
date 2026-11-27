export type Platform = 'kick' | 'tiktok' | 'youtube' | 'twitch'

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'unavailable'

export type MessageType = 'chat' | 'reply' | 'special'

export type TtsProviderId = 'windows-onecore' | 'windows-sapi' | 'azure' | 'openai'

export type TtsPlaybackState = 'idle' | 'speaking' | 'paused' | 'error'

export type AudioOutputMode = 'private' | 'broadcast'

export interface NormalizedMessage {
  id: string
  platform: Platform
  userId: string | null
  username: string
  message: string
  timestamp: string
  messageType: MessageType
  channelId?: string
  channelName?: string
  badges: string[]
  replyTo?: {
    userId: string | null
    username: string
    message: string
  }
}

export interface PlatformStatus {
  platform: Platform
  label: string
  state: ConnectionState
  detail: string
  channel?: string
  lastMessageAt?: string
}

export interface VoiceDescriptor {
  id: string
  name: string
  locale: string
  gender?: string
  provider: TtsProviderId
}

export interface TtsState {
  provider: TtsProviderId
  state: TtsPlaybackState
  muted: boolean
  pendingCount: number
  currentUsername?: string
  currentMessage?: string
  error?: string
}

export interface AudioOutputDevice {
  id: string
  label: string
}

export interface VoiceSettings {
  provider: TtsProviderId
  voiceId: string
  language: string
  speed: number
  volume: number
  outputDeviceId: string
  outputDeviceLabel: string
  outputMode: AudioOutputMode
  azureRegion: string
}

export interface FilterSettings {
  ignoredUsers: string[]
  blockedWords: string[]
  maxInputLength: number
  maxSpeechLength: number
  readLinks: boolean
  readEmojis: boolean
  avoidRepeatedMessages: boolean
  duplicateWindowSeconds: number
  priorityUsers: string[]
}

export interface OverlaySettings {
  fontFamily: string
  fontSize: number
  textColor: string
  backgroundColor: string
  backgroundOpacity: number
  maxMessages: number
  showUsername: boolean
  showPlatform: boolean
}

export interface KickSettings {
  channelSlug: string
  clientId: string
  broadcasterUserId: number | null
}

export interface SetupSettings {
  completed: boolean
}

export interface AppSettings {
  voice: VoiceSettings
  filters: FilterSettings
  overlay: OverlaySettings
  kick: KickSettings
  setup: SetupSettings
}

export type TunnelState = 'stopped' | 'downloading' | 'starting' | 'running' | 'error'

export interface TunnelStatus {
  state: TunnelState
  detail: string
  publicUrl: string | null
  webhookUrl: string | null
  version: string | null
}

export interface ServerInfo {
  port: number
  webhookPort: number
  localBaseUrl: string
  webhookPath: string
  overlayUrl: string
}

export interface AppSnapshot {
  settings: AppSettings
  kickStatus: PlatformStatus
  tiktokStatus: PlatformStatus
  ttsState: TtsState
  messages: NormalizedMessage[]
  serverInfo: ServerInfo | null
  tunnelStatus: TunnelStatus
}

export interface KickConnectRequest {
  channelSlug: string
  clientId: string
  clientSecret: string
}

export interface AudioJob {
  jobId: string
  text: string
  username: string
  format: 'wav' | 'mp3'
  audio: Uint8Array
}

export interface KickWebhookHeaders {
  messageId: string
  timestamp: string
  signature: string
  eventType: string
  eventVersion: string
  subscriptionId: string
}

export interface KickChatEvent {
  message_id: string
  content: string
  created_at: string
  broadcaster: {
    user_id: number
    username: string
    channel_slug: string
  }
  sender?: {
    is_anonymous?: boolean
    user_id?: number | null
    username?: string | null
    channel_slug?: string | null
    identity?: {
      badges?: Array<{ text?: string; type?: string; count?: number }>
    } | null
  }
  replies_to?: {
    message_id: string
    content: string
    sender?: {
      user_id?: number | null
      username?: string | null
    }
  } | null
}

export interface PlatformConnector<TConnectRequest = unknown> {
  readonly platform: Platform
  connect(request: TConnectRequest): Promise<PlatformStatus>
  disconnect(): Promise<PlatformStatus>
  getStatus(): PlatformStatus
}
