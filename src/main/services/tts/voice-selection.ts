import type { VoiceDescriptor } from '@shared/types'

export function selectVoiceForLanguage(
  voices: VoiceDescriptor[],
  requestedVoiceId: string,
  language: string
): string {
  const requested = voices.find((voice) => voice.id === requestedVoiceId)
  if (!language || language === 'auto') return requested?.id ?? ''

  const normalized = language.toLocaleLowerCase('en-US')
  const baseLanguage = normalized.split('-')[0] ?? normalized
  if (requested?.locale.toLocaleLowerCase('en-US') === normalized) return requested.id

  const matching =
    voices.find((voice) => voice.locale.toLocaleLowerCase('en-US') === normalized) ??
    voices.find((voice) =>
      voice.locale.toLocaleLowerCase('en-US').startsWith(`${baseLanguage}-`)
    )
  return matching?.id ?? requested?.id ?? ''
}
