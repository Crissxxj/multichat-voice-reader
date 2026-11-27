import type { TtsProviderId, VoiceDescriptor } from '@shared/types'

export interface TtsSynthesisRequest {
  text: string
  voiceId: string
  language: string
  speed: number
  volume: number
}

export interface TtsSynthesisResult {
  audio: Buffer
  format: 'wav' | 'mp3'
}

export interface TtsProvider {
  readonly id: TtsProviderId
  readonly name: string
  listVoices(): Promise<VoiceDescriptor[]>
  synthesize(request: TtsSynthesisRequest): Promise<TtsSynthesisResult>
}
