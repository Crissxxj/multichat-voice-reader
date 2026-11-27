import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { WindowsOneCoreProvider } from '../src/main/services/tts/windows-onecore-provider'

describe('WindowsOneCoreProvider', () => {
  let directory: string | null = null

  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true })
    directory = null
  })

  it.skipIf(process.platform !== 'win32')(
    'enumera voces WinRT instaladas y genera un WAV real',
    async () => {
      directory = await mkdtemp(join(tmpdir(), 'multichat-onecore-test-'))
      const provider = new WindowsOneCoreProvider(directory)
      const voices = await provider.listVoices()
      expect(voices.length).toBeGreaterThan(0)
      expect(voices.every((voice) => voice.provider === 'windows-onecore')).toBe(true)

      const voice = voices.find((item) => item.locale.toLowerCase().startsWith('es-')) ?? voices[0]
      if (!voice) return
      const result = await provider.synthesize({
        text: 'Prueba de una voz moderna de Windows.',
        voiceId: voice.id,
        language: voice.locale,
        speed: 1,
        volume: 0.8
      })
      expect(result.format).toBe('wav')
      expect(result.audio.length).toBeGreaterThan(100)
      expect(result.audio.subarray(0, 4).toString('ascii')).toBe('RIFF')
    },
    75_000
  )
})
