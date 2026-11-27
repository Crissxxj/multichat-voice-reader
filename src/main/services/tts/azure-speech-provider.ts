import type { VoiceDescriptor } from '@shared/types'
import type {
  TtsProvider,
  TtsSynthesisRequest,
  TtsSynthesisResult
} from './tts-provider'
import { selectVoiceForLanguage } from './voice-selection'

const OUTPUT_FORMAT = 'riff-24khz-16bit-mono-pcm'

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function azureError(action: string, status: number): Error {
  if (status === 401 || status === 403) {
    return new Error('Azure rechazó la clave o la región. Revisa ambos valores en el recurso de Speech.')
  }
  if (status === 429) {
    return new Error('Azure alcanzó el límite de solicitudes. Espera un momento antes de reintentar.')
  }
  return new Error(`Azure Speech no pudo ${action} (HTTP ${status}).`)
}

export class AzureSpeechProvider implements TtsProvider {
  static readonly credentialName = 'azure.speechKey'
  readonly id = 'azure' as const
  readonly name = 'Azure Speech (neural)'
  private cachedVoices: VoiceDescriptor[] = []
  private cachedRegion = ''
  private cachedAt = 0

  constructor(
    private readonly getCredential: () => Promise<string | null>,
    private readonly getRegion: () => string
  ) {}

  async listVoices(): Promise<VoiceDescriptor[]> {
    const region = this.region()
    if (
      region === this.cachedRegion &&
      Date.now() - this.cachedAt < 5 * 60 * 1000 &&
      this.cachedVoices.length > 0
    ) {
      return [...this.cachedVoices]
    }

    const response = await fetch(`${this.baseUrl()}/cognitiveservices/voices/list`, {
      headers: { 'Ocp-Apim-Subscription-Key': await this.key() },
      signal: AbortSignal.timeout(20_000)
    })
    if (!response.ok) throw azureError('obtener las voces', response.status)
    const parsed = await response.json() as unknown
    if (!Array.isArray(parsed)) throw new Error('Azure devolvió una lista de voces no válida.')

    const voices = parsed
      .filter((voice): voice is Record<string, unknown> => Boolean(voice) && typeof voice === 'object')
      .map((voice) => ({
        id: String(voice.ShortName ?? ''),
        name: String(voice.DisplayName ?? voice.ShortName ?? 'Voz de Azure'),
        locale: String(voice.Locale ?? ''),
        gender: String(voice.Gender ?? 'Unknown'),
        provider: this.id
      }))
      .filter((voice) => Boolean(voice.id) && Boolean(voice.locale))
      .sort((a, b) => a.locale.localeCompare(b.locale) || a.name.localeCompare(b.name))

    this.cachedVoices = voices
    this.cachedRegion = region
    this.cachedAt = Date.now()
    return [...voices]
  }

  async synthesize(request: TtsSynthesisRequest): Promise<TtsSynthesisResult> {
    const voices = await this.listVoices()
    const voiceId = selectVoiceForLanguage(voices, request.voiceId, request.language) || voices[0]?.id
    const voice = voices.find((item) => item.id === voiceId)
    if (!voice) throw new Error('Selecciona una voz de Azure disponible.')
    const text = request.text.trim()
    if (!text) throw new Error('No hay texto para sintetizar.')

    const rate = `${Math.round((request.speed - 1) * 100)}%`
    const ssml =
      `<speak version="1.0" xml:lang="${escapeXml(voice.locale)}">` +
      `<voice name="${escapeXml(voice.id)}">` +
      `<prosody rate="${rate}">${escapeXml(text)}</prosody>` +
      '</voice></speak>'
    const response = await fetch(`${this.baseUrl()}/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': await this.key(),
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': OUTPUT_FORMAT,
        'User-Agent': 'MultiChatVoiceReader'
      },
      body: ssml,
      signal: AbortSignal.timeout(60_000)
    })
    if (!response.ok) throw azureError('sintetizar el texto', response.status)
    const audio = Buffer.from(await response.arrayBuffer())
    if (audio.length < 100 || audio.subarray(0, 4).toString('ascii') !== 'RIFF') {
      throw new Error('Azure Speech devolvió un archivo WAV no válido.')
    }
    return { audio, format: 'wav' }
  }

  private async key(): Promise<string> {
    const key = (await this.getCredential())?.trim()
    if (!key) throw new Error('Guarda la clave de tu recurso de Azure Speech para usar las voces neurales.')
    return key
  }

  private region(): string {
    const region = this.getRegion().trim().toLocaleLowerCase('en-US')
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(region)) {
      throw new Error('Indica una región válida de Azure, por ejemplo westeurope.')
    }
    return region
  }

  private baseUrl(): string {
    return `https://${this.region()}.tts.speech.microsoft.com`
  }
}
