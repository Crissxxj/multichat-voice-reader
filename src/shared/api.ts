import type {
  AppSettings,
  AppSnapshot,
  AudioJob,
  KickConnectRequest,
  NormalizedMessage,
  PlatformStatus,
  ServerInfo,
  TtsProviderId,
  TtsState,
  TunnelStatus,
  VoiceDescriptor
} from './types'
import type { SettingsPatch } from './schemas'

export interface MultiChatApi {
  getSnapshot(): Promise<AppSnapshot>
  copyText(text: string): Promise<void>
  openChatWindow(): Promise<void>
  updateSettings(patch: SettingsPatch): Promise<AppSnapshot>
  kickConnect(request: KickConnectRequest): Promise<PlatformStatus>
  kickDisconnect(): Promise<PlatformStatus>
  kickStatus(): Promise<PlatformStatus>
  tiktokConnect(): Promise<PlatformStatus>
  tiktokDisconnect(): Promise<PlatformStatus>
  tiktokStatus(): Promise<PlatformStatus>
  getVoices(provider?: TtsProviderId): Promise<VoiceDescriptor[]>
  testVoice(): Promise<void>
  pauseTts(): Promise<TtsState>
  resumeTts(): Promise<TtsState>
  setMuted(muted: boolean): Promise<TtsState>
  skipTts(): Promise<TtsState>
  clearTtsQueue(): Promise<TtsState>
  getServerInfo(): Promise<ServerInfo>
  setOpenAiKey(key: string): Promise<void>
  setAzureKey(key: string): Promise<void>
  rotateOverlayToken(): Promise<ServerInfo>
  startTunnel(): Promise<TunnelStatus>
  stopTunnel(): Promise<TunnelStatus>
  getTunnelStatus(): Promise<TunnelStatus>
  completeAudio(jobId: string): Promise<void>
  onMessage(callback: (message: NormalizedMessage) => void): () => void
  onPlatformStatus(callback: (status: PlatformStatus) => void): () => void
  onTtsState(callback: (state: TtsState) => void): () => void
  onTtsAudio(callback: (job: AudioJob) => void): () => void
  onSettingsChanged(callback: (settings: AppSettings) => void): () => void
  onTunnelStatus(callback: (status: TunnelStatus) => void): () => void
}
