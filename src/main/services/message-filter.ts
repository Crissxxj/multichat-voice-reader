import type { FilterSettings } from '@shared/types'

export interface FilterDecision {
  accepted: boolean
  reason?: string
  speechText?: string
  priority: boolean
}

const URL_PATTERN = /(?:\bhttps?:\/\/|\bwww\.)[^\s<>"']+/giu
const EMOJI_PATTERN = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu
const KICK_EMOTE_PATTERN = /\[emote:(\d+):([^\u005D]+)\u005D/giu

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase('es')
}

export function normalizedForRepeat(value: string): string {
  return normalized(value).replace(/\s+/gu, ' ').slice(0, 1000)
}

export function listToSet(values: string[]): Set<string> {
  return new Set(values.map(normalized).filter(Boolean))
}

export function isPriorityUser(username: string, priorityUsers: string[]): boolean {
  return listToSet(priorityUsers).has(normalized(username))
}

export function removeDuplicateSpaces(value: string): string {
  return value.replace(/\s+/gu, ' ').trim()
}

export function truncateSpeech(value: string, maximumLength: number): string {
  if (value.length <= maximumLength) return value
  const clipped = value.slice(0, Math.max(0, maximumLength - 1))
  const lastSpace = clipped.lastIndexOf(' ')
  const base = lastSpace > maximumLength * 0.6 ? clipped.slice(0, lastSpace) : clipped
  return `${base.trimEnd()}…`
}

export function prepareMessageForSpeech(
  content: string,
  filters: FilterSettings
): { text: string; removedLinks: boolean } {
  let text = content
  let removedLinks = false

  text = text.replace(KICK_EMOTE_PATTERN, (_match, _id: string, name: string) =>
    filters.readEmojis ? ` ${name.trim()} ` : ' '
  )

  if (!filters.readLinks) {
    text = text.replace(URL_PATTERN, (match) => {
      removedLinks = true
      return match
    })
    // Se eliminan las URL, no se las pronuncia como caracteres.
    text = text.replace(URL_PATTERN, ' ')
  }

  if (!filters.readEmojis) {
    text = text.replace(EMOJI_PATTERN, ' ')
  }

  return { text: removeDuplicateSpaces(text), removedLinks }
}

export function evaluateMessage(
  username: string,
  content: string,
  filters: FilterSettings
): FilterDecision {
  const normalizedUsername = normalized(username)
  const ignored = listToSet(filters.ignoredUsers)
  const blocked = listToSet(filters.blockedWords)
  const priority = isPriorityUser(username, filters.priorityUsers)

  if (ignored.has(normalizedUsername)) {
    return { accepted: false, reason: 'usuario ignorado', priority }
  }

  if (content.length > filters.maxInputLength) {
    return { accepted: false, reason: 'mensaje demasiado largo', priority }
  }

  const normalizedContent = normalized(content)
  if ([...blocked].some((word) => normalizedContent.includes(word))) {
    return { accepted: false, reason: 'palabra bloqueada', priority }
  }

  const prepared = prepareMessageForSpeech(content, filters)
  if (!prepared.text) {
    return { accepted: false, reason: 'sin texto legible', priority }
  }

  return {
    accepted: true,
    speechText: truncateSpeech(prepared.text, filters.maxSpeechLength),
    priority
  }
}
