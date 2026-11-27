import { describe, expect, it } from 'vitest'
import { AppSettingsSchema, KickConnectRequestSchema } from '@shared/schemas'
import { DEFAULT_SETTINGS } from '@shared/defaults'

describe('schemas', () => {
  it('acepta los valores por defecto', () => {
    expect(AppSettingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS)
  })

  it('rechaza velocidades fuera de rango', () => {
    expect(() =>
      AppSettingsSchema.parse({
        ...DEFAULT_SETTINGS,
        voice: { ...DEFAULT_SETTINGS.voice, speed: 4 }
      })
    ).toThrow()
  })

  it('rechaza un slug de Kick con caracteres no permitidos', () => {
    expect(() =>
      KickConnectRequestSchema.parse({
        channelSlug: 'canal con espacios',
        clientId: 'client',
        clientSecret: 'secret'
      })
    ).toThrow()
  })
})
