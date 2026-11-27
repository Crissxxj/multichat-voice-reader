import type { AppSettings, PlatformStatus, TtsState } from './types'

export const DEFAULT_SETTINGS: AppSettings = {
  voice: {
    provider: 'windows-onecore',
    voiceId: '',
    language: 'es-ES',
    speed: 1,
    volume: 0.8,
    outputDeviceId: '',
    outputDeviceLabel: 'Dispositivo predeterminado',
    outputMode: 'private',
    azureRegion: 'westeurope'
  },
  filters: {
    ignoredUsers: [],
    blockedWords: [],
    maxInputLength: 500,
    maxSpeechLength: 280,
    readLinks: false,
    readEmojis: true,
    avoidRepeatedMessages: true,
    duplicateWindowSeconds: 30,
    priorityUsers: []
  },
  overlay: {
    fontFamily: 'Inter, Segoe UI, sans-serif',
    fontSize: 24,
    textColor: '#f8fafc',
    backgroundColor: '#020617',
    backgroundOpacity: 0.72,
    maxMessages: 8,
    showUsername: true,
    showPlatform: true
  },
  kick: {
    channelSlug: '',
    clientId: '',
    broadcasterUserId: null
  },
  setup: {
    completed: false
  }
}

export const INITIAL_KICK_STATUS: PlatformStatus = {
  platform: 'kick',
  label: 'Kick',
  state: 'disconnected',
  detail: 'Desconectado'
}

export const INITIAL_TIKTOK_STATUS: PlatformStatus = {
  platform: 'tiktok',
  label: 'TikTok · TikFinity',
  state: 'disconnected',
  detail: 'Desconectado de TikFinity.'
}

export const INITIAL_TTS_STATE: TtsState = {
  provider: 'windows-onecore',
  state: 'idle',
  muted: false,
  pendingCount: 0
}
