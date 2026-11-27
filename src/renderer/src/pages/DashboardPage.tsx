import type { AppSnapshot, TtsState } from '@shared/types'
import { Icon, type IconName } from '@renderer/components/Icon'
import { SectionHeading, StatusBadge } from '@renderer/components/Controls'
import { PlatformBadge } from '@renderer/components/PlatformBadge'

export type TtsAction = 'pause' | 'resume' | 'mute' | 'skip' | 'clear'

interface DashboardPageProps {
  snapshot: AppSnapshot
  busyAction: TtsAction | null
  onTtsAction: (action: TtsAction) => Promise<void>
  onRefresh: () => Promise<void>
  refreshing: boolean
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
  return clean.toLocaleUpperCase('es') || '??'
}

function stateCopy(state: TtsState): string {
  if (state.state === 'speaking') return 'La voz está reproduciendo un mensaje.'
  if (state.state === 'paused') return 'La lectura está pausada.'
  if (state.state === 'error') return state.error ?? 'Ocurrió un error durante la lectura.'
  if (state.pendingCount > 0) return `${state.pendingCount} mensajes esperando lectura.`
  return 'Todo listo. No hay mensajes pendientes.'
}

export function DashboardPage({
  snapshot,
  busyAction,
  onTtsAction,
  onRefresh,
  refreshing
}: DashboardPageProps): React.JSX.Element {
  const { ttsState, kickStatus, tiktokStatus, serverInfo, messages } = snapshot
  const recentMessages = messages.slice(-50).reverse()
  const voiceReady = ttsState.state !== 'error'
  const hasActiveMessage = ttsState.state === 'speaking' || ttsState.state === 'paused'

  const controls: Array<{
    action: TtsAction
    label: string
    icon: IconName
    disabled: boolean
    tone?: 'primary' | 'danger'
  }> = [
    {
      action: 'pause',
      label: 'Pausar',
      icon: 'pause',
      disabled: ttsState.state !== 'speaking'
    },
    {
      action: 'resume',
      label: 'Reanudar',
      icon: 'play',
      disabled: ttsState.state !== 'paused',
      tone: 'primary'
    },
    {
      action: 'mute',
      label: ttsState.muted ? 'Activar sonido' : 'Silenciar',
      icon: ttsState.muted ? 'volume' : 'mute',
      disabled: false
    },
    {
      action: 'skip',
      label: 'Saltar',
      icon: 'skip',
      disabled: ttsState.state === 'idle' && ttsState.pendingCount === 0
    },
    {
      action: 'clear',
      label: 'Limpiar cola',
      icon: 'trash',
      disabled: ttsState.state === 'idle' && ttsState.pendingCount === 0,
      tone: 'danger'
    }
  ]

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Centro de control"
        title="Principal"
        description="Supervisa la conexión, la lectura de voz y la actividad reciente del chat."
        action={
          <button
            className="button button-secondary"
            disabled={refreshing}
            onClick={() => void onRefresh()}
            type="button"
          >
            <Icon className={refreshing ? 'spin' : undefined} name="refresh" size={17} />
            Actualizar
          </button>
        }
      />

      <section className="status-grid" aria-label="Estado general">
        <article className="card status-card">
          <div className="status-card-top">
            <span className="metric-icon metric-icon-violet">
              <Icon name="platform" size={22} />
            </span>
            <StatusBadge state={kickStatus.state} />
          </div>
          <span className="metric-label">Plataforma Kick</span>
          <strong className="metric-value">
            {kickStatus.channel || kickStatus.label}
          </strong>
          <p>{kickStatus.detail}</p>
        </article>

        <article className="card status-card">
          <div className="status-card-top">
            <span className="metric-icon metric-icon-cyan">
              <PlatformBadge platform="tiktok" showLabel={false} />
            </span>
            <StatusBadge state={tiktokStatus.state} />
          </div>
          <span className="metric-label">TikTok · fuente no oficial</span>
          <strong className="metric-value">{tiktokStatus.channel || 'TikFinity'}</strong>
          <p>{tiktokStatus.detail}</p>
        </article>

        <article className="card status-card">
          <div className="status-card-top">
            <span className="metric-icon metric-icon-cyan">
              <Icon name="voice" size={22} />
            </span>
            <StatusBadge state={ttsState.state} />
          </div>
          <span className="metric-label">Lector de voz</span>
          <strong className="metric-value">
            {hasActiveMessage && ttsState.currentUsername
              ? ttsState.currentUsername
              : voiceReady
                ? 'Preparado'
                : 'Con errores'}
          </strong>
          <p>{stateCopy(ttsState)}</p>
        </article>

        <article className="card status-card">
          <div className="status-card-top">
            <span className="metric-icon metric-icon-emerald">
              <Icon name="server" size={22} />
            </span>
            <StatusBadge state={serverInfo ? 'connected' : 'disconnected'} label={serverInfo ? 'Activo' : 'Sin iniciar'} />
          </div>
          <span className="metric-label">Servidor de overlay</span>
          <strong className="metric-value">
            {serverInfo ? `Puerto ${serverInfo.port}` : 'No disponible'}
          </strong>
          <p>
            {serverInfo
              ? `Overlay en ${serverInfo.localBaseUrl}`
              : 'El servidor aún no ha iniciado.'}
          </p>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="card voice-console">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Reproducción</span>
              <h3>Control de lectura</h3>
            </div>
            <span className={`queue-counter${ttsState.pendingCount > 0 ? ' is-active' : ''}`}>
              {ttsState.pendingCount} pendiente{ttsState.pendingCount === 1 ? '' : 's'}
            </span>
          </div>

          <div className="now-speaking">
            <div className="voice-orb" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="now-speaking-copy">
              <span className="metric-label">Ahora</span>
              <strong>
                {hasActiveMessage && ttsState.currentUsername
                  ? ttsState.currentUsername
                  : ttsState.state === 'paused'
                    ? 'Lectura pausada'
                    : 'Sin mensaje activo'}
              </strong>
              <p>
                {hasActiveMessage && ttsState.currentMessage
                  ? ttsState.currentMessage
                  : 'Los mensajes nuevos aparecerán aquí cuando se reproduzcan.'}
              </p>
            </div>
          </div>

          {ttsState.error ? (
            <div className="inline-alert inline-alert-error">
              <Icon name="alert" size={18} />
              <span>{ttsState.error}</span>
            </div>
          ) : null}

          <div className="control-grid">
            {controls.map((control) => (
              <button
                className={`button ${control.tone === 'primary' ? 'button-primary' : control.tone === 'danger' ? 'button-danger-soft' : 'button-secondary'}`}
                disabled={control.disabled || busyAction !== null}
                key={control.action}
                onClick={() => void onTtsAction(control.action)}
                type="button"
              >
                <Icon name={control.icon} size={18} />
                {busyAction === control.action ? 'Procesando…' : control.label}
              </button>
            ))}
          </div>
        </article>

        <article className="card activity-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">En directo</span>
              <h3>Chat reciente</h3>
            </div>
            <span className="subtle-count">{messages.length} en memoria</span>
          </div>

          {recentMessages.length > 0 ? (
            <div className="message-list" role="log" aria-live="polite">
              {recentMessages.map((message) => (
                <div className="message-item" key={message.id}>
                  <span className="avatar" aria-hidden="true">
                    {messageInitials(message.username)}
                  </span>
                  <div className="message-content">
                    <div className="message-meta">
                      <strong>{message.username}</strong>
                      <PlatformBadge compact platform={message.platform} />
                      <time dateTime={message.timestamp}>{formatTime(message.timestamp)}</time>
                    </div>
                    <p>{message.message}</p>
                    {message.badges.length > 0 ? (
                      <div className="badge-row">
                        {message.badges.map((badge, index) => (
                          <span className="message-badge" key={`${badge}-${index}`}>
                            {badge}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-inline">
              <Icon name="chat" size={26} />
              <strong>Aún no hay mensajes</strong>
              <p>Conecta Kick o TikFinity para recibir el chat en tiempo real.</p>
            </div>
          )}
        </article>
      </section>
    </div>
  )
}
