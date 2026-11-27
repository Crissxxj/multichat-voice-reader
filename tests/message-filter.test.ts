import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import {
  evaluateMessage,
  prepareMessageForSpeech,
  truncateSpeech
} from '../src/main/services/message-filter'

const filters = DEFAULT_SETTINGS.filters

describe('message-filter', () => {
  it('ignora usuarios sin distinguir mayúsculas', () => {
    const result = evaluateMessage('Spammer', 'hola', {
      ...filters,
      ignoredUsers: ['spammer']
    })
    expect(result.accepted).toBe(false)
    expect(result.reason).toBe('usuario ignorado')
  })

  it('bloquea palabras sin distinguir mayúsculas', () => {
    const result = evaluateMessage('User', 'Esto es una PALABRA prohibida', {
      ...filters,
      blockedWords: ['palabra prohibida']
    })
    expect(result.accepted).toBe(false)
    expect(result.reason).toBe('palabra bloqueada')
  })

  it('elimina enlaces cuando la lectura de enlaces está desactivada', () => {
    const prepared = prepareMessageForSpeech('Mira https://example.com/path', {
      ...filters,
      readLinks: false
    })
    expect(prepared.text).toBe('Mira')
    expect(prepared.removedLinks).toBe(true)
  })

  it('elimina emojis Unicode pero conserva emotes de Kick como texto', () => {
    const prepared = prepareMessageForSpeech('Hola 👋 [emote:42:CLAP]', {
      ...filters,
      readEmojis: false
    })
    expect(prepared.text).toBe('Hola')
  })

  it('pronuncia el nombre del emote de Kick cuando los emojis están permitidos', () => {
    const prepared = prepareMessageForSpeech('Hola [emote:42:CLAP]', {
      ...filters,
      readEmojis: true
    })
    expect(prepared.text).toBe('Hola CLAP')
  })

  it('trunca por una frontera de palabra y añade elipsis', () => {
    expect(truncateSpeech('uno dos tres cuatro cinco', 14)).toBe('uno dos tres…')
  })

  it('marca usuarios prioritarios', () => {
    const result = evaluateMessage('Vip', 'mensaje', {
      ...filters,
      priorityUsers: ['vip']
    })
    expect(result.priority).toBe(true)
  })

  it('rechaza mensajes que superan la longitud de entrada', () => {
    const result = evaluateMessage('User', 'a'.repeat(31), {
      ...filters,
      maxInputLength: 30
    })
    expect(result.accepted).toBe(false)
    expect(result.reason).toBe('mensaje demasiado largo')
  })
})
