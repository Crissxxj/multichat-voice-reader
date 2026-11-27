import { afterEach, describe, expect, it, vi } from 'vitest'
import { AzureSpeechProvider } from '../src/main/services/tts/azure-speech-provider'

function wavResponse(): Response {
  const bytes = Buffer.alloc(256, 1)
  bytes.write('RIFF', 0, 'ascii')
  bytes.write('WAVE', 8, 'ascii')
  return new Response(bytes, { status: 200 })
}

function provider(): AzureSpeechProvider {
  return new AzureSpeechProvider(async () => 'azure-key', () => 'westeurope')
}

describe('AzureSpeechProvider', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('consulta el endpoint regional oficial y cifra la clave fuera de la URL', async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://westeurope.tts.speech.microsoft.com/cognitiveservices/voices/list')
      expect(String(url)).not.toContain('azure-key')
      expect(init?.headers).toMatchObject({ 'Ocp-Apim-Subscription-Key': 'azure-key' })
      return new Response(JSON.stringify([
        { ShortName: 'es-ES-ElviraNeural', DisplayName: 'Elvira', Locale: 'es-ES', Gender: 'Female' }
      ]), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const voices = await provider().listVoices()
    expect(voices).toEqual([
      { id: 'es-ES-ElviraNeural', name: 'Elvira', locale: 'es-ES', gender: 'Female', provider: 'azure' }
    ])
  })

  it('genera SSML seguro y solicita WAV compatible', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = []
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
      requests.push({ url: String(url), init })
      if (requests.length === 1) {
        return new Response(JSON.stringify([
          { ShortName: 'es-ES-ElviraNeural', DisplayName: 'Elvira', Locale: 'es-ES', Gender: 'Female' }
        ]), { status: 200 })
      }
      return wavResponse()
    }))

    const result = await provider().synthesize({
      text: 'Hola <b>"chat"</b> & bienvenidos',
      voiceId: 'es-ES-ElviraNeural',
      language: 'es-ES',
      speed: 1.2,
      volume: 0.8
    })
    const synthesis = requests[1]
    expect(synthesis?.url).toBe('https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1')
    expect(synthesis?.init?.headers).toMatchObject({
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm'
    })
    const body = String(synthesis?.init?.body)
    expect(body).toContain('Hola &lt;b&gt;&quot;chat&quot;&lt;/b&gt; &amp; bienvenidos')
    expect(body).toContain('<prosody rate="20%">')
    expect(body).not.toContain('Hola <b>')
    expect(result.audio.subarray(0, 4).toString('ascii')).toBe('RIFF')
  })

  it('explica un error de autenticación sin revelar la clave', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })))
    await expect(provider().listVoices()).rejects.toThrow('Azure rechazó la clave o la región')
    await expect(provider().listVoices()).rejects.not.toThrow('azure-key')
  })
})
