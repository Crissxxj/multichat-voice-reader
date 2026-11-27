import { describe, expect, it } from 'vitest'
import type { VoiceDescriptor } from '@shared/types'
import { selectVoiceForLanguage } from '../src/main/services/tts/voice-selection'

const voices: VoiceDescriptor[] = [
  { id: 'pablo', name: 'Pablo', locale: 'es-ES', provider: 'windows-onecore' },
  { id: 'helena', name: 'Helena', locale: 'es-ES', provider: 'windows-onecore' },
  { id: 'dalia', name: 'Dalia', locale: 'es-MX', provider: 'windows-onecore' }
]

describe('selectVoiceForLanguage', () => {
  it('conserva la voz elegida cuando coincide con el idioma', () => {
    expect(selectVoiceForLanguage(voices, 'helena', 'es-ES')).toBe('helena')
  })

  it('cambia a una voz disponible al elegir otro idioma', () => {
    expect(selectVoiceForLanguage(voices, 'pablo', 'es-MX')).toBe('dalia')
  })

  it('usa el idioma base cuando no existe la región exacta', () => {
    expect(selectVoiceForLanguage(voices, '', 'es-419')).toBe('pablo')
  })
})
