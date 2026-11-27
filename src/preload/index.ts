import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type { MultiChatApi } from '@shared/api'
import type {
  AppSettings,
  AudioJob,
  NormalizedMessage,
  PlatformStatus,
  TtsState,
  TunnelStatus
} from '@shared/types'

function subscribe<T>(
  channel: string,
  callback: (payload: T) => void
): () => void {
  const listener = (_event: IpcRendererEvent, payload: T): void => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: MultiChatApi = {
  getSnapshot: () => ipcRenderer.invoke('app:getSnapshot'),
  copyText: (text) => ipcRenderer.invoke('app:copyText', text),
  openChatWindow: () => ipcRenderer.invoke('chat:open'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  kickConnect: (request) => ipcRenderer.invoke('kick:connect', request),
  kickDisconnect: () => ipcRenderer.invoke('kick:disconnect'),
  kickStatus: () => ipcRenderer.invoke('kick:status'),
  tiktokConnect: () => ipcRenderer.invoke('tiktok:connect'),
  tiktokDisconnect: () => ipcRenderer.invoke('tiktok:disconnect'),
  tiktokStatus: () => ipcRenderer.invoke('tiktok:status'),
  getVoices: (provider) => ipcRenderer.invoke('tts:getVoices', provider),
  testVoice: () => ipcRenderer.invoke('tts:test'),
  pauseTts: () => ipcRenderer.invoke('tts:pause'),
  resumeTts: () => ipcRenderer.invoke('tts:resume'),
  setMuted: (muted) => ipcRenderer.invoke('tts:setMuted', muted),
  skipTts: () => ipcRenderer.invoke('tts:skip'),
  clearTtsQueue: () => ipcRenderer.invoke('tts:clear'),
  getServerInfo: () => ipcRenderer.invoke('server:info'),
  setOpenAiKey: (key) => ipcRenderer.invoke('secrets:setOpenAiKey', key),
  setAzureKey: (key) => ipcRenderer.invoke('secrets:setAzureKey', key),
  rotateOverlayToken: () => ipcRenderer.invoke('server:rotateOverlayToken'),
  startTunnel: () => ipcRenderer.invoke('tunnel:start'),
  stopTunnel: () => ipcRenderer.invoke('tunnel:stop'),
  getTunnelStatus: () => ipcRenderer.invoke('tunnel:status'),
  completeAudio: (jobId) => ipcRenderer.invoke('tts:completeAudio', jobId),
  onMessage: (callback) => subscribe<NormalizedMessage>('messages:new', callback),
  onPlatformStatus: (callback) => subscribe<PlatformStatus>('platform:status', callback),
  onTtsState: (callback) => subscribe<TtsState>('tts:state', callback),
  onTtsAudio: (callback) => subscribe<AudioJob>('tts:audio', callback),
  onSettingsChanged: (callback) =>
    subscribe<AppSettings>('settings:changed', callback),
  onTunnelStatus: (callback) => subscribe<TunnelStatus>('tunnel:status', callback)
}

contextBridge.exposeInMainWorld('multichat', api)
