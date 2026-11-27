import { useEffect, useRef } from 'react'
import type { NormalizedMessage } from '@shared/types'
import { Icon } from '@renderer/components/Icon'
import { PlatformBadge } from '@renderer/components/PlatformBadge'

interface ChatMessageListProps {
  messages: NormalizedMessage[]
  autoScroll?: boolean
  emptyTitle?: string
  emptyDescription?: string
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Ahora'
  return new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(date)
}

function messageInitials(username: string): string {
  const clean = username.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2)
  return clean.toLocaleUpperCase() || '??'
}

export function ChatMessageList({
  messages,
  autoScroll = true,
  emptyTitle = 'Aún no hay mensajes',
  emptyDescription = 'Conecta Kick o TikFinity para empezar a recibir el chat en tiempo real.'
}: ChatMessageListProps): React.JSX.Element {
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!autoScroll || !listRef.current) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [autoScroll, messages])

  if (messages.length === 0) {
    return (
      <div className="chat-empty">
        <div className="chat-empty-platforms" aria-hidden="true">
          <PlatformBadge platform="kick" showLabel={false} />
          <PlatformBadge platform="tiktok" showLabel={false} />
        </div>
        <Icon name="chat" size={28} />
        <strong>{emptyTitle}</strong>
        <p>{emptyDescription}</p>
      </div>
    )
  }

  return (
    <div className="chat-message-list" ref={listRef} role="log" aria-live="polite" aria-relevant="additions">
      {messages.map((message) => (
        <article className={`chat-message chat-message-${message.platform}`} key={`${message.platform}:${message.id}`}>
          <span className="avatar" aria-hidden="true">{messageInitials(message.username)}</span>
          <div className="chat-message-body">
            <div className="chat-message-meta">
              <PlatformBadge compact platform={message.platform} />
              <strong>{message.username}</strong>
              <time dateTime={message.timestamp}>{formatTime(message.timestamp)}</time>
            </div>
            <p>{message.message}</p>
            {message.badges.length > 0 ? (
              <div className="badge-row">
                {message.badges.map((badge, index) => (
                  <span className="message-badge" key={`${badge}-${index}`}>{badge}</span>
                ))}
              </div>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  )
}
