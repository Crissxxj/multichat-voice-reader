import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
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
[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime] | Out-Null
$result = @(
  [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | ForEach-Object {
    [PSCustomObject]@{
      id = $_.Id
      name = $_.DisplayName
      locale = $_.Language
      gender = $_.Gender.ToString()
    }
  }
)
ConvertTo-Json -InputObject $result -Compress
`.trim()

const SYNTHESIZE_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding
$text = [Console]::In.ReadToEnd()
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime] | Out-Null
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and
  $_.IsGenericMethod -and
  $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]
function Await-WinRt($operation, [Type]$resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $task.Wait()
  $task.Result
}
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$stream = $inputStream = $output = $null
try {
  if ($env:MCVR_TTS_VOICE) {
    $voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices |
      Where-Object Id -eq $env:MCVR_TTS_VOICE |
      Select-Object -First 1
    if (-not $voice) { throw 'La voz moderna seleccionada ya no está instalada.' }
    $synth.Voice = $voice
  }
  $rate = [double]::Parse($env:MCVR_TTS_RATE, [System.Globalization.CultureInfo]::InvariantCulture)
  $synth.Options.SpeakingRate = $rate
  $stream = Await-WinRt ($synth.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  if ($stream.ContentType -ne 'audio/wav') { throw "Formato de audio inesperado: $($stream.ContentType)" }
  $inputStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream.GetInputStreamAt(0))
  $output = [System.IO.File]::Create($env:MCVR_TTS_OUTPUT)
  $inputStream.CopyTo($output)
} finally {
  if ($output) { $output.Dispose() }
  if ($inputStream) { $inputStream.Dispose() }
  if ($stream) { $stream.Dispose() }
  $synth.Dispose()
}
`.trim()

export class WindowsOneCoreProvider implements TtsProvider {
  readonly id = 'windows-onecore' as const
  readonly name = 'Windows (voces modernas)'
  private cachedVoices: VoiceDescriptor[] = []
  private cachedAt = 0

  constructor(private readonly temporaryDirectory: string) {}

  async listVoices(): Promise<VoiceDescriptor[]> {
    if (Date.now() - this.cachedAt < 5 * 60 * 1000 && this.cachedVoices.length > 0) {
      return [...this.cachedVoices]
    }
    const result = await runWindowsPowerShell(LIST_VOICES_SCRIPT, {
      timeoutMs: 15_000,
      errorMessage: 'Windows no pudo enumerar las voces modernas.'
    })
    const raw = result.stdout.trim()
    if (!raw) return []
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Error('Windows devolvió una lista de voces modernas no válida.')
    }
    const voices = Array.isArray(parsed) ? parsed : [parsed]
    const descriptors = voices
      .filter((voice): voice is Record<string, unknown> => Boolean(voice))
      .map((voice) => ({
        id: String(voice.id ?? ''),
        name: String(voice.name ?? 'Voz de Windows'),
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
          MCVR_TTS_RATE: request.speed.toFixed(2)
        },
        timeoutMs: 60_000,
        errorMessage: 'Windows no pudo generar el audio con la voz moderna.'
      })
      const audio = await readFile(outputPath)
      if (audio.length < 100 || audio.subarray(0, 4).toString('ascii') !== 'RIFF') {
        throw new Error('Windows generó un archivo WAV no válido.')
      }
      return { audio, format: 'wav' }
    } finally {
      await rm(outputPath, { force: true }).catch(() => undefined)
    }
  }
}
