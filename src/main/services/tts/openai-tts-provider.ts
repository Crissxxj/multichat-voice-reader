import type { VoiceDescriptor } from '@shared/types'
import type {
  TtsProvider,
  TtsSynthesisRequest,
  TtsSynthesisResult
} from './tts-provider'

const OPENAI_TTS_URL = 'https://api.openai.com/v1/audio/speech'
const OPENAI_API_KEY_CREDENTIAL = 'tts.openAiApiKey'

const OPENAI_VOICES = [
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'onyx',
  'nova',
  'sage',
  'shimmer',
  'verse',
  'marin',
  'cedar'
] as const

export class OpenAiTtsProvider implements TtsProvider {
  readonly id = 'openai' as const
  readonly name = 'OpenAI TTS'

  constructor(private readonly getApiKey: () => Promise<string | null>) {}

  async listVoices(): Promise<VoiceDescriptor[]> {
    return OPENAI_VOICES.map((voice) => ({
      id: voice,
      name: voice.charAt(0).toUpperCase() + voice.slice(1),
      locale: 'multi',
      provider: this.id
    }))
  }

  async synthesize(request: TtsSynthesisRequest): Promise<TtsSynthesisResult> {
    const apiKey = await this.getApiKey()
    if (!apiKey) {
      throw new Error('Configura la clave de OpenAI para usar este proveedor.')
    }

    let response: Response
    try {
      response = await fetch(OPENAI_TTS_URL, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(60_000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini-tts',
          voice: request.voiceId || 'alloy',
          input: request.text,
          response_format: 'mp3',
          speed: request.speed,
          ...(request.language && request.language !== 'auto'
            ? { instructions: `Speak the text using the language and locale ${request.language}.` }
            : {})
        })
      })
    } catch {
      throw new Error('No se pudo contactar con el proveedor OpenAI TTS.')
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error('OpenAI rechazó la clave de API configurada.')
      }
      if (response.status === 429) {
        throw new Error('OpenAI TTS ha alcanzado su límite de solicitudes.')
      }
      throw new Error(`OpenAI TTS devolvió un error HTTP ${response.status}.`)
    }

    const audio = Buffer.from(await response.arrayBuffer())
    if (audio.length === 0) throw new Error('OpenAI TTS devolvió un audio vacío.')
    return { audio, format: 'mp3' }
  }

  static get credentialName(): string {
    return OPENAI_API_KEY_CREDENTIAL
  }
}
