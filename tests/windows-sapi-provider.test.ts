import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { WindowsSapiProvider } from '../src/main/services/tts/windows-sapi-provider'

describe('WindowsSapiProvider', () => {
  let directory: string | null = null

  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true })
    directory = null
  })

  it.skipIf(process.platform !== 'win32')(
    'lista voces instaladas y genera un archivo WAV reproducible',
    async () => {
      directory = await mkdtemp(join(tmpdir(), 'multichat-sapi-test-'))
      const provider = new WindowsSapiProvider(directory)
      const voices = await provider.listVoices()
      expect(Array.isArray(voices)).toBe(true)
      if (voices.length === 0) return

      const result = await provider.synthesize({
        text: 'Prueba de voz de MultiChat.',
        voiceId: voices[0]?.id ?? '',
        language: voices[0]?.locale ?? 'auto',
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
