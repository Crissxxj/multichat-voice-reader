import { mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { VoiceDescriptor } from '@shared/types'
import type {
  TtsProvider,
  TtsSynthesisRequest,
  TtsSynthesisResult
} from './tts-provider'
import { runWindowsPowerShell } from './windows-powershell'
import { selectVoiceForLanguage } from './voice-selection'

const LIST_VOICES_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$result = @()
foreach ($voice in $synth.GetInstalledVoices()) {
  if ($voice.Enabled) {
    $result += [PSCustomObject]@{
      id = $voice.VoiceInfo.Name
      name = $voice.VoiceInfo.Name
      locale = $voice.VoiceInfo.Culture.Name
      gender = $voice.VoiceInfo.Gender.ToString()
    }
  }
}
$synth.Dispose()
ConvertTo-Json -InputObject $result -Compress
`.trim()

const SYNTHESIZE_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding
$text = [Console]::In.ReadToEnd()
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = [int]$env:MCVR_TTS_RATE
$synth.Volume = [int]$env:MCVR_TTS_VOLUME
if ($env:MCVR_TTS_VOICE) { $synth.SelectVoice($env:MCVR_TTS_VOICE) }
$synth.SetOutputToWaveFile($env:MCVR_TTS_OUTPUT)
try {
  $synth.Speak($text)
} finally {
  $synth.Dispose()
}
`.trim()

export class WindowsSapiProvider implements TtsProvider {
  readonly id = 'windows-sapi' as const
  readonly name = 'Windows (SAPI)'
  private cachedVoices: VoiceDescriptor[] = []
  private cachedAt = 0

  constructor(private readonly temporaryDirectory: string) {}

  async listVoices(): Promise<VoiceDescriptor[]> {
    if (Date.now() - this.cachedAt < 5 * 60 * 1000 && this.cachedVoices.length > 0) {
      return [...this.cachedVoices]
    }
    const result = await runWindowsPowerShell(LIST_VOICES_SCRIPT, {
      timeoutMs: 15_000,
      errorMessage: 'Windows SAPI no pudo enumerar las voces.'
    })
    const raw = result.stdout.trim()
    if (!raw) return []
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Error('Windows SAPI devolvió una lista de voces no válida.')
    }
    const voices = Array.isArray(parsed) ? parsed : [parsed]
    const descriptors = voices
      .filter((voice): voice is Record<string, unknown> => Boolean(voice))
      .map((voice) => ({
        id: String(voice.id ?? voice.name ?? ''),
        name: String(voice.name ?? voice.id ?? 'Voz de Windows'),
        locale: String(voice.locale ?? 'es-ES'),
        gender: String(voice.gender ?? 'Unknown'),
        provider: this.id
      }))
      .filter((voice) => Boolean(voice.id))
    this.cachedVoices = descriptors
    this.cachedAt = Date.now()
    return [...descriptors]
  }

  async synthesize(request: TtsSynthesisRequest): Promise<TtsSynthesisResult> {
    await mkdir(this.temporaryDirectory, { recursive: true })
    const outputPath = join(this.temporaryDirectory, `${randomUUID()}.wav`)
    const sapiRate = Math.max(
      -10,
      Math.min(10, Math.round((request.speed - 1) * 10))
    )
    // El volumen final se controla en tiempo real en el elemento de audio del renderer.
    const sapiVolume = 100
    const selectedVoice = selectVoiceForLanguage(
      await this.listVoices(),
      request.voiceId,
      request.language
    )

    try {
      await runWindowsPowerShell(SYNTHESIZE_SCRIPT, {
        input: request.text,
        env: {
          MCVR_TTS_OUTPUT: outputPath,
          MCVR_TTS_VOICE: selectedVoice,
          MCVR_TTS_RATE: String(sapiRate),
          MCVR_TTS_VOLUME: String(sapiVolume)
        },
        timeoutMs: 60_000,
        errorMessage: 'Windows SAPI no pudo generar el audio.'
      })
      const audio = await readFile(outputPath)
      if (audio.length === 0) throw new Error('Windows SAPI generó un archivo vacío.')
      return { audio, format: 'wav' }
    } finally {
      await rm(outputPath, { force: true }).catch(() => undefined)
    }
  }
}
