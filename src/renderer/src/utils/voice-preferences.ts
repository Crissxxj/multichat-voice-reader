import type { VoiceDescriptor } from '@shared/types'

export function choosePreferredVoice(
  voices: VoiceDescriptor[],
  language = 'es-ES'
): VoiceDescriptor | null {
  if (voices.length === 0) return null
  const normalized = language.toLocaleLowerCase('en-US')
  const base = normalized === 'auto' ? 'es' : normalized.split('-')[0] || 'es'
  return (
    voices.find((voice) => voice.locale.toLocaleLowerCase('en-US') === normalized) ??
    voices.find((voice) => voice.locale.toLocaleLowerCase('en-US').startsWith(`${base}-`)) ??
    voices.find((voice) => voice.locale.toLocaleLowerCase('en-US').startsWith('es-')) ??
    voices[0] ??
    null
  )
}
