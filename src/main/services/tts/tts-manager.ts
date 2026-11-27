import { randomUUID } from 'node:crypto'
import type {
  AudioJob,
  TtsProviderId,
  TtsState,
  VoiceDescriptor
} from '@shared/types'
import type { AppStore } from '../app-store'
import type { CredentialStore } from '../credential-store'
import type { AcceptedMessage } from '../message-pipeline'
import { logger } from '../../utils/logger'
import { OpenAiTtsProvider } from './openai-tts-provider'
import { AzureSpeechProvider } from './azure-speech-provider'
import type { TtsProvider } from './tts-provider'
import { WindowsSapiProvider } from './windows-sapi-provider'
import { WindowsOneCoreProvider } from './windows-onecore-provider'

interface SpeechJob {
  id: string
  text: string
  username: string
  priority: boolean
}

const MAX_QUEUE_SIZE = 500

export class TtsManager {
  private state: TtsState = {
    provider: 'windows-onecore',
    state: 'idle',
    muted: false,
    pendingCount: 0
  }
  private readonly queue: SpeechJob[] = []
  private currentJob: SpeechJob | null = null
  private processing = false
  private completion: ((result: 'played' | 'skipped' | 'failed') => void) | null = null
  private readonly providers: Map<TtsProviderId, TtsProvider>

  constructor(
    private readonly store: AppStore,
    credentials: CredentialStore,
    temporaryDirectory: string,
    private readonly onState: (state: TtsState) => void,
    private readonly onAudio: (job: AudioJob) => void
  ) {
    const oneCoreProvider = new WindowsOneCoreProvider(temporaryDirectory)
    const windowsProvider = new WindowsSapiProvider(temporaryDirectory)
    const azureProvider = new AzureSpeechProvider(
      () => credentials.get(AzureSpeechProvider.credentialName),
      () => this.store.getSettings().voice.azureRegion
    )
    const openAiProvider = new OpenAiTtsProvider(() =>
      credentials.get(OpenAiTtsProvider.credentialName)
    )
    this.providers = new Map<TtsProviderId, TtsProvider>([
      [oneCoreProvider.id, oneCoreProvider],
      [windowsProvider.id, windowsProvider],
      [azureProvider.id, azureProvider],
      [openAiProvider.id, openAiProvider]
    ])
    this.state.provider = this.store.getSettings().voice.provider
  }

  getState(): TtsState {
    return { ...this.state }
  }

  async listVoices(providerId?: TtsProviderId): Promise<VoiceDescriptor[]> {
    const provider = this.getProvider(providerId ?? this.store.getSettings().voice.provider)
    return provider.listVoices()
  }

  enqueue(accepted: AcceptedMessage): void {
    if (this.queue.length >= MAX_QUEUE_SIZE) {
      const removed = this.queue.shift()
      logger.warn('TtsManager', 'Se descartó el mensaje más antiguo por límite de cola')
      if (removed?.id === this.currentJob?.id) this.currentJob = null
    }

    const job: SpeechJob = {
      id: randomUUID(),
      text: accepted.speechText,
      username: accepted.message.username,
      priority: accepted.priority
    }

    if (accepted.priority) {
      const firstNormalIndex = this.queue.findIndex((item) => !item.priority)
      if (firstNormalIndex === -1) this.queue.push(job)
      else this.queue.splice(firstNormalIndex, 0, job)
    } else {
      this.queue.push(job)
    }

    this.updateState({ pendingCount: this.queue.length })
    void this.processQueue()
  }

  pause(): TtsState {
    this.updateState({ state: 'paused' })
    return this.getState()
  }

  resume(): TtsState {
    this.updateState({ state: this.currentJob ? 'speaking' : 'idle' })
    void this.processQueue()
    return this.getState()
  }

  setMuted(muted: boolean): TtsState {
    this.updateState({ muted })
    return this.getState()
  }

  skip(): TtsState {
    if (this.currentJob) {
      this.completion?.('skipped')
      this.completion = null
    }
    this.updateState({ state: this.state.state === 'paused' ? 'paused' : 'idle' })
    return this.getState()
  }

  clear(): TtsState {
    this.queue.splice(0, this.queue.length)
    if (this.currentJob) {
      this.completion?.('skipped')
      this.completion = null
    }
    this.updateState({ pendingCount: 0, state: 'idle' })
    return this.getState()
  }

  completeAudio(jobId: string): void {
    if (!this.currentJob || this.currentJob.id !== jobId) return
    this.completion?.('played')
    this.completion = null
  }

  async testVoice(): Promise<void> {
    if (this.currentJob || this.queue.length > 0) {
      throw new Error(
        'Espera a que termine la cola o límpiala antes de probar otra voz.'
      )
    }
    const settings = this.store.getSettings().voice
    const provider = this.getProvider(settings.provider)
    const testId = `test:${randomUUID()}`
    this.updateState({ state: 'speaking', currentUsername: 'Prueba de voz' })

    try {
      const result = await provider.synthesize({
        text: 'Esta es una prueba de la voz de MultiChat Voice Reader.',
        voiceId: settings.voiceId,
        language: settings.language,
        speed: settings.speed,
        volume: settings.volume
      })
      this.onAudio({
        jobId: testId,
        text: 'Prueba de voz',
        username: 'Prueba',
        format: result.format,
        audio: new Uint8Array(result.audio)
      })
      this.updateState({ state: 'idle', currentUsername: undefined, currentMessage: undefined })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error desconocido de TTS.'
      this.updateState({ state: 'error', error: message })
      throw new Error(message)
    }
  }

  private isPaused(): boolean {
    return this.state.state === 'paused'
  }

  private getProvider(providerId: TtsProviderId): TtsProvider {
    const provider = this.providers.get(providerId)
    if (!provider) throw new Error('El proveedor TTS seleccionado no existe.')
    return provider
  }

  private async processQueue(): Promise<void> {
    if (this.processing) return
    this.processing = true

    try {
      while (this.queue.length > 0) {
        if (this.state.state === 'paused') break
        const job = this.queue.shift()
        this.updateState({ pendingCount: this.queue.length })
        if (!job) break

        this.currentJob = job
        this.updateState({
          state: 'speaking',
          currentUsername: job.username,
          currentMessage: job.text,
          error: undefined
        })

        try {
          const settings = this.store.getSettings().voice
          const provider = this.getProvider(settings.provider)
          const result = await provider.synthesize({
            text: job.text,
            voiceId: settings.voiceId,
            language: settings.language,
            speed: settings.speed,
            volume: settings.volume
          })

          if (this.isPaused()) {
            // La cola no avanza mientras el usuario mantiene la pausa.
            this.queue.unshift(job)
            this.updateState({ pendingCount: this.queue.length })
            break
          }

          this.onAudio({
            jobId: job.id,
            text: job.text,
            username: job.username,
            format: result.format,
            audio: new Uint8Array(result.audio)
          })
          await this.waitForCompletion(job.id)
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Error desconocido de TTS.'
          logger.warn('TtsManager', 'No se pudo sintetizar un mensaje', error)
          this.updateState({ state: 'error', error: message })
          await new Promise((resolve) => setTimeout(resolve, 1200))
        } finally {
          this.currentJob = null
          this.completion = null
        }
      }
    } finally {
      this.processing = false
      if (this.queue.length === 0 && this.state.state !== 'error') {
        this.updateState({
          state: 'idle',
          pendingCount: 0,
          currentUsername: undefined,
          currentMessage: undefined
        })
      }
    }
  }

  private waitForCompletion(jobId: string): Promise<void> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.completion = null
        resolve()
      }, 120_000)
      this.completion = (result) => {
        clearTimeout(timeout)
        if (result === 'failed') {
          this.updateState({ state: 'error', error: 'No se pudo reproducir el audio.' })
        }
        resolve()
      }
      if (this.currentJob?.id !== jobId) {
        clearTimeout(timeout)
        this.completion = null
        resolve()
      }
    })
  }

  private updateState(patch: Partial<TtsState>): void {
    this.state = { ...this.state, ...patch }
    this.onState(this.getState())
  }
}
