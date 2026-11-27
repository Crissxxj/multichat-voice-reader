import { useMemo, useState } from 'react'
import type { NormalizedMessage } from '@shared/types'
import { ChatMessageList } from '@renderer/components/ChatMessageList'
import { Icon } from '@renderer/components/Icon'
import { PlatformBadge } from '@renderer/components/PlatformBadge'
import { SectionHeading } from '@renderer/components/Controls'
import { getErrorMessage, type Notify } from '@renderer/types'

type ChatFilter = 'all' | 'kick' | 'tiktok'

interface ChatPageProps {
  messages: NormalizedMessage[]
  standalone?: boolean
  notify?: Notify
}

export function ChatPage({
  messages,
  standalone = false,
  notify
}: ChatPageProps): React.JSX.Element {
  const [filter, setFilter] = useState<ChatFilter>('all')
  const [autoScroll, setAutoScroll] = useState(true)
  const [opening, setOpening] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const visibleMessages = useMemo(
    () => filter === 'all' ? messages : messages.filter((message) => message.platform === filter),
    [filter, messages]
  )
  const kickCount = useMemo(() => messages.filter((message) => message.platform === 'kick').length, [messages])
  const openWindow = async (): Promise<void> => {
    setOpening(true)
    setActionError(null)
    try {
      await window.multichat.openChatWindow()
      notify?.('success', 'El chat unificado se abrió en otra ventana.')
    } catch (error) {
      const message = `No se pudo abrir la ventana de chat: ${getErrorMessage(error)}`
      setActionError(message)
      notify?.('error', message)
    } finally {
      setOpening(false)
    }
  }

  const filters = (
    <div className="chat-filters" aria-label="Filtrar mensajes por plataforma" role="group">
      <button aria-pressed={filter === 'all'} className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')} type="button">
        Todos <span>{messages.length}</span>
      </button>
      <button aria-pressed={filter === 'kick'} className={filter === 'kick' ? 'is-active' : ''} onClick={() => setFilter('kick')} type="button">
        <PlatformBadge compact platform="kick" /> <span>{kickCount}</span>
      </button>
      <button aria-pressed={filter === 'tiktok'} className={filter === 'tiktok' ? 'is-active' : ''} onClick={() => setFilter('tiktok')} type="button">
        <PlatformBadge compact platform="tiktok" /> <span>{messages.filter((message) => message.platform === 'tiktok').length}</span>
      </button>
    </div>
  )

  const chatList = (
    <ChatMessageList
      autoScroll={autoScroll}
      emptyDescription={filter === 'tiktok'
        ? 'Abre TikFinity Desktop, conéctalo al LIVE y activa el puente opcional en Plataformas.'
        : 'Conecta Kick o TikFinity para empezar a recibir mensajes. Cada mensaje mostrará el logotipo de su plataforma.'}
      emptyTitle={filter === 'tiktok' ? 'No hay mensajes de TikTok' : 'El chat está esperando mensajes'}
      messages={visibleMessages}
    />
  )

  if (standalone) {
    return (
      <main className="chat-window-shell">
        <header className="chat-window-header">
          <div className="chat-window-title">
            <span className="brand-mark small" aria-hidden="true"><span /><span /><span /><span /></span>
            <div><strong>Chat unificado</strong><span>Kick y TikTok en una sola ventana</span></div>
          </div>
          <span className="subtle-count">{visibleMessages.length} mensajes</span>
        </header>
        <div className="chat-window-toolbar">
          {filters}
          <button aria-pressed={autoScroll} className={`chat-autoscroll${autoScroll ? ' is-active' : ''}`} onClick={() => setAutoScroll((current) => !current)} type="button">
            <Icon name={autoScroll ? 'check' : 'close'} size={14} /> Auto
          </button>
        </div>
        {chatList}
        <footer className="chat-window-footer">Vista en tiempo real · Los mensajes no se guardan en disco</footer>
      </main>
    )
  }

  return (
    <div className="page-stack chat-page">
      <SectionHeading
        action={
          <button className="button button-primary" disabled={opening} onClick={() => void openWindow()} type="button">
            <Icon className={opening ? 'spin' : undefined} name={opening ? 'refresh' : 'external'} size={17} />
            {opening ? 'Abriendo…' : 'Abrir en otra ventana'}
          </button>
        }
        description="Lee los mensajes de tus plataformas en un solo lugar, con su logotipo y una ventana independiente para tu segunda pantalla."
        eyebrow="En tiempo real"
        title="Chat unificado"
      />

      {actionError ? <div className="inline-alert inline-alert-error"><Icon name="alert" size={18} /><span>{actionError}</span></div> : null}

      <section className="card unified-chat-card">
        <div className="unified-chat-toolbar">
          {filters}
          <button aria-pressed={autoScroll} className={`chat-autoscroll${autoScroll ? ' is-active' : ''}`} onClick={() => setAutoScroll((current) => !current)} type="button">
            <Icon name={autoScroll ? 'check' : 'close'} size={14} />
            Desplazamiento automático
          </button>
        </div>
        {chatList}
        <div className="unified-chat-status">
          <span>{visibleMessages.length} visibles de {messages.length} en memoria</span>
          <span><PlatformBadge compact platform="kick" /> API oficial · <PlatformBadge compact platform="tiktok" /> TikFinity opcional (no oficial)</span>
        </div>
      </section>
    </div>
  )
}
