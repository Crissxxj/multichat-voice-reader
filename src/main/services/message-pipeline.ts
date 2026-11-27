import type { FilterSettings, NormalizedMessage } from '@shared/types'
import { evaluateMessage, normalizedForRepeat } from './message-filter'

export interface AcceptedMessage {
  message: NormalizedMessage
  speechText: string
  priority: boolean
}

interface RepeatEntry {
  expiresAt: number
}

export class MessagePipeline {
  private readonly seenIds = new Map<string, number>()
  private readonly repeatedMessages = new Map<string, RepeatEntry>()
  private messages: NormalizedMessage[] = []
  private operationsSinceCleanup = 0

  constructor(
    private readonly getFilters: () => FilterSettings,
    private readonly onAccepted: (accepted: AcceptedMessage) => void
  ) {}

  ingest(message: NormalizedMessage): boolean {
    this.cleanup()
    const now = Date.now()
    const previous = this.seenIds.get(message.id)
    if (previous && previous > now) return false

    this.seenIds.set(message.id, now + 10 * 60 * 1000)
    this.messages.push(message)
    if (this.messages.length > 200) this.messages.splice(0, this.messages.length - 200)

    const filters = this.getFilters()
    const decision = evaluateMessage(message.username, message.message, filters)

    if (decision.accepted && decision.speechText) {
      if (filters.avoidRepeatedMessages && this.isRepeated(message, filters)) {
        return true
      }
      this.onAccepted({
        message,
        speechText: decision.speechText,
        priority: decision.priority
      })
    }

    return true
  }

  list(): NormalizedMessage[] {
    return [...this.messages]
  }

  clear(): void {
    this.messages = []
  }

  private isRepeated(
    message: NormalizedMessage,
    filters: FilterSettings
  ): boolean {
    const key = `${message.platform}:${message.userId ?? message.username}:${normalizedForRepeat(message.message)}`
    const now = Date.now()
    const existing = this.repeatedMessages.get(key)
    if (existing && existing.expiresAt > now) return true

    this.repeatedMessages.set(key, {
      expiresAt: now + filters.duplicateWindowSeconds * 1000
    })
    return false
  }

  private cleanup(): void {
    this.operationsSinceCleanup += 1
    if (this.operationsSinceCleanup < 100) return
    this.operationsSinceCleanup = 0
    const now = Date.now()
    for (const [id, expiresAt] of this.seenIds) {
      if (expiresAt <= now) this.seenIds.delete(id)
    }
    for (const [key, entry] of this.repeatedMessages) {
      if (entry.expiresAt <= now) this.repeatedMessages.delete(key)
    }
  }
}
