import { useEffect, useState, type FormEvent } from 'react'
import type { KickSettings, Platform, PlatformStatus, TunnelStatus } from '@shared/types'
import { Icon } from '@renderer/components/Icon'
import { SectionHeading, StatusBadge } from '@renderer/components/Controls'
import { TunnelPanel } from '@renderer/components/TunnelPanel'
import { PlatformBadge } from '@renderer/components/PlatformBadge'
import type { Notify } from '@renderer/types'

interface PlatformsPageProps {
  kickStatus: PlatformStatus
  kickSettings: KickSettings
  tiktokStatus: PlatformStatus
  onConnect: (request: {
    channelSlug: string
    clientId: string
    clientSecret: string
  }) => Promise<boolean>
  onDisconnect: () => Promise<void>
  onRefreshStatus: () => Promise<void>
  onTiktokConnect: () => Promise<boolean>
  onTiktokDisconnect: () => Promise<void>
  onTiktokRefreshStatus: () => Promise<void>
  tunnelStatus: TunnelStatus
  onTunnelChange: (status: TunnelStatus) => void
  notify: Notify
}

interface FuturePlatform {
  id: Platform
  name: string
  description: string
}

const futurePlatforms: FuturePlatform[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    description: 'Pendiente de implementar con la API oficial y credenciales del canal.'
  },
  {
    id: 'twitch',
    name: 'Twitch',
    description: 'Pendiente de implementar con EventSub/Helix y un token autorizado.'
  }
]

export function PlatformsPage({
  kickStatus,
  kickSettings,
  tiktokStatus,
  onConnect,
  onDisconnect,
  onRefreshStatus,
  onTiktokConnect,
  onTiktokDisconnect,
  onTiktokRefreshStatus,
  tunnelStatus,
  onTunnelChange,
  notify
}: PlatformsPageProps): React.JSX.Element {
  const [channelSlug, setChannelSlug] = useState(kickSettings.channelSlug)
  const [clientId, setClientId] = useState(kickSettings.clientId)
  const [clientSecret, setClientSecret] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState<'connect' | 'disconnect' | 'status' | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [tiktokBusy, setTiktokBusy] = useState<'connect' | 'disconnect' | 'status' | null>(null)

  useEffect(() => {
    if (!dirty) {
      setChannelSlug(kickSettings.channelSlug)
      setClientId(kickSettings.clientId)
    }
  }, [dirty, kickSettings.channelSlug, kickSettings.clientId])

  const connected = kickStatus.state === 'connected'
  const connecting = kickStatus.state === 'connecting' || busy === 'connect'

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setFormError(null)
    const slug = channelSlug.trim()
    const id = clientId.trim()
    const secret = clientSecret.trim()
    if (!slug || !id) {
      setFormError('Completa el canal y el Client ID. El secreto solo hace falta la primera vez.')
      return
    }
    setBusy('connect')
    const success = await onConnect({
      channelSlug: slug,
      clientId: id,
      clientSecret: secret
    })
    setBusy(null)
    if (success) {
      setClientSecret('')
      setDirty(false)
    }
  }

  const disconnect = async (): Promise<void> => {
    setBusy('disconnect')
    await onDisconnect()
    setBusy(null)
  }

  const refresh = async (): Promise<void> => {
    setBusy('status')
    await onRefreshStatus()
    setBusy(null)
  }

  const connectTiktok = async (): Promise<void> => {
    setTiktokBusy('connect')
    await onTiktokConnect()
    setTiktokBusy(null)
  }

  const disconnectTiktok = async (): Promise<void> => {
    setTiktokBusy('disconnect')
    await onTiktokDisconnect()
    setTiktokBusy(null)
  }

  const refreshTiktok = async (): Promise<void> => {
    setTiktokBusy('status')
    await onTiktokRefreshStatus()
    setTiktokBusy(null)
  }

  const tiktokConnected = tiktokStatus.state === 'connected'
  const tiktokConnecting = tiktokStatus.state === 'connecting' || tiktokBusy === 'connect'

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Conectores"
        title="Plataformas"
        description="Conecta Kick directamente o recibe TikTok mediante el puente local opcional de TikFinity."
      />

      <section className="platform-layout">
        <article className="card platform-panel">
          <div className="platform-hero">
            <span className="platform-logo kick-logo">K</span>
            <div>
              <div className="platform-title-row">
                <h3>Kick</h3>
                <StatusBadge state={kickStatus.state} />
              </div>
              <p>Chat oficial mediante eventos de webhook de tu canal.</p>
            </div>
          </div>

          <form className="form-stack" onSubmit={(event) => void submit(event)}>
            <div className="field-group">
              <label htmlFor="channel-slug">Canal</label>
              <div className="input-prefix-wrap">
                <span>kick.com/</span>
                <input
                  autoComplete="off"
                  id="channel-slug"
                  onChange={(event) => {
                    setChannelSlug(event.currentTarget.value)
                    setDirty(true)
                  }}
                  placeholder="mi-canal"
                  spellCheck={false}
                  value={channelSlug}
                />
              </div>
              <small>Es el nombre de usuario del canal, sin la URL.</small>
            </div>

            <div className="field-group">
              <label htmlFor="client-id">Client ID</label>
              <input
                autoComplete="off"
                id="client-id"
                onChange={(event) => {
                  setClientId(event.currentTarget.value)
                  setDirty(true)
                }}
                placeholder="Identificador de la aplicación"
                spellCheck={false}
                value={clientId}
              />
            </div>

            <div className="field-group">
              <label htmlFor="client-secret">Client Secret</label>
              <div className="secret-input-wrap">
                <Icon name="key" size={17} />
                <input
                  autoComplete="new-password"
                  id="client-secret"
                  onChange={(event) => {
                    setClientSecret(event.currentTarget.value)
                    setDirty(true)
                  }}
                  placeholder="Vacío para usar el secreto guardado"
                  spellCheck={false}
                  type="password"
                  value={clientSecret}
                />
              </div>
              <small>Necesario la primera vez. Después queda cifrado y puedes dejar este campo vacío.</small>
            </div>

            {formError ? (
              <div className="inline-alert inline-alert-error">
                <Icon name="alert" size={18} />
                <span>{formError}</span>
              </div>
            ) : null}

            <div className="button-row">
              <button
                className="button button-primary"
                disabled={busy !== null || connected}
                type="submit"
              >
                <Icon name={connecting ? 'refresh' : 'link'} className={connecting ? 'spin' : undefined} size={18} />
                {connecting ? 'Conectando…' : connected ? 'Kick conectado' : 'Conectar Kick'}
              </button>
              <button
                className="button button-danger-soft"
                disabled={busy !== null || !connected && kickStatus.state !== 'error'}
                onClick={() => void disconnect()}
                type="button"
              >
                Desconectar
              </button>
            </div>
          </form>

          <div className="connection-details">
            <div>
              <span>Estado</span>
              <strong>{kickStatus.detail}</strong>
            </div>
            {kickStatus.channel ? (
              <div>
                <span>Canal</span>
                <strong>{kickStatus.channel}</strong>
              </div>
            ) : null}
            {kickStatus.lastMessageAt ? (
              <div>
                <span>Último mensaje</span>
                <strong>{new Date(kickStatus.lastMessageAt).toLocaleTimeString('es-ES')}</strong>
              </div>
            ) : null}
            <button
              aria-label="Actualizar estado de Kick"
              className="icon-button"
              disabled={busy !== null}
              onClick={() => void refresh()}
              title="Actualizar estado"
              type="button"
            >
              <Icon className={busy === 'status' ? 'spin' : undefined} name="refresh" size={18} />
            </button>
          </div>
        </article>

        <aside className="platform-side-stack">
          <TunnelPanel
            compact
            notify={notify}
            onChange={onTunnelChange}
            status={tunnelStatus}
          />

          <article className="card guide-card">
            <span className="metric-icon metric-icon-violet">
              <Icon name="settings" size={21} />
            </span>
            <h3>Configuración oficial</h3>
            <p>
              Crea una aplicación en el panel de Kick, añade el webhook de la aplicación y
              suscribe los eventos de chat del canal.
            </p>
            <ol className="step-list">
              <li>
                <span>1</span>
                <p>Abre Developer Settings en el panel de Kick.</p>
              </li>
              <li>
                <span>2</span>
                <p>Registra una aplicación y copia su Client ID y Client Secret.</p>
              </li>
              <li>
                <span>3</span>
                <p>Crea la conexión HTTPS y pega en Kick la URL completa que aparece arriba.</p>
              </li>
              <li>
                <span>4</span>
                <p>MultiChat se suscribe a <code>chat.message.sent</code> al conectar.</p>
              </li>
            </ol>
            <a
              className="inline-link"
              href="https://kick.com/settings/developer"
              rel="noreferrer"
              target="_blank"
            >
              Abrir panel de Kick
              <Icon name="external" size={15} />
            </a>
          </article>

          <article className="card privacy-note">
            <Icon name="key" size={20} />
            <div>
              <h3>Credenciales protegidas</h3>
              <p>
                El Client Secret no se guarda en los ajustes de la interfaz. MultiChat utiliza
                el almacén seguro disponible en Windows.
              </p>
            </div>
          </article>
        </aside>
      </section>

      <section className="platform-layout" aria-label="Conexión de TikTok mediante TikFinity">
        <article className="card platform-panel">
          <div className="platform-hero">
            <span className="platform-logo platform-cyan">
              <PlatformBadge platform="tiktok" showLabel={false} />
            </span>
            <div>
              <div className="platform-title-row">
                <h3>TikTok mediante TikFinity</h3>
                <StatusBadge state={tiktokStatus.state} />
              </div>
              <p>Puente local opcional · fuente no oficial de TikTok.</p>
            </div>
          </div>

          <div className="form-stack">
            <div className="inline-alert inline-alert-warning">
              <Icon name="alert" size={18} />
              <span>
                TikFinity es un producto independiente y no está afiliado a TikTok. Su conexión
                puede cambiar o dejar de funcionar. MultiChat no se conecta directamente a TikTok.
              </span>
            </div>

            <div className="field-group">
              <span className="field-label">Endpoint local documentado</span>
              <code>ws://localhost:21213/</code>
              <small>
                No necesitas introducir tu contraseña, Client Secret ni cookies de TikTok en MultiChat.
              </small>
            </div>

            <div className="button-row">
              <button
                className="button button-primary"
                disabled={tiktokBusy !== null || tiktokConnected}
                id="tikfinity-connect"
                onClick={() => void connectTiktok()}
                type="button"
              >
                <Icon name={tiktokConnecting ? 'refresh' : 'link'} className={tiktokConnecting ? 'spin' : undefined} size={18} />
                {tiktokConnecting ? 'Conectando…' : tiktokConnected ? 'TikFinity conectado' : 'Conectar TikFinity'}
              </button>
              <button
                className="button button-danger-soft"
                disabled={tiktokBusy !== null || tiktokStatus.state === 'disconnected'}
                id="tikfinity-disconnect"
                onClick={() => void disconnectTiktok()}
                type="button"
              >
                Desconectar
              </button>
            </div>
          </div>

          <div className="connection-details">
            <div>
              <span>Estado</span>
              <strong>{tiktokStatus.detail}</strong>
            </div>
            {tiktokStatus.lastMessageAt ? (
              <div>
                <span>Último mensaje</span>
                <strong>{new Date(tiktokStatus.lastMessageAt).toLocaleTimeString('es-ES')}</strong>
              </div>
            ) : null}
            <button
              aria-label="Actualizar estado de TikFinity"
              className="icon-button"
              disabled={tiktokBusy !== null}
              onClick={() => void refreshTiktok()}
              title="Actualizar estado"
              type="button"
            >
              <Icon className={tiktokBusy === 'status' ? 'spin' : undefined} name="refresh" size={18} />
            </button>
          </div>
        </article>

        <aside className="platform-side-stack">
          <article className="card guide-card">
            <span className="metric-icon metric-icon-cyan">
              <PlatformBadge platform="tiktok" showLabel={false} />
            </span>
            <h3>Cómo activar el puente</h3>
            <p>TikFinity Desktop debe estar abierto en este mismo equipo.</p>
            <ol className="step-list">
              <li><span>1</span><p>Instala y abre TikFinity Desktop desde su web oficial.</p></li>
              <li><span>2</span><p>Configura tu canal y conecta TikFinity a tu TikTok LIVE.</p></li>
              <li><span>3</span><p>Desactiva el TTS de TikFinity si vas a utilizar la voz de MultiChat.</p></li>
              <li><span>4</span><p>Pulsa <strong>Conectar TikFinity</strong>. Los comentarios aparecerán con el logo de TikTok.</p></li>
            </ol>
            <a
              className="inline-link"
              href="https://tikfinity.zerody.one/app/"
              rel="noreferrer"
              target="_blank"
            >
              Descargar TikFinity Desktop
              <Icon name="external" size={15} />
            </a>
          </article>

          <article className="card privacy-note">
            <Icon name="key" size={20} />
            <div>
              <h3>Solo eventos de chat</h3>
              <p>
                MultiChat valida cada evento local y procesa únicamente comentarios. Regalos,
                seguidores, me gusta y otros eventos se ignoran y no se leen por voz.
              </p>
            </div>
          </article>
        </aside>
      </section>

      <section className="future-section">
        <div className="subsection-heading">
          <div>
            <span className="eyebrow">Próximamente</span>
            <h3>Más plataformas</h3>
          </div>
          <p>Los conectores se activarán cuando sus APIs estén disponibles.</p>
        </div>
        <div className="future-grid">
          {futurePlatforms.map((platform) => (
            <article className="card future-card" key={platform.name}>
              <PlatformBadge platform={platform.id} showLabel={false} />
              <div className="future-card-copy">
                <div className="platform-title-row">
                  <h4>{platform.name}</h4>
                  <StatusBadge state="unavailable" label="No disponible" />
                </div>
                <p>{platform.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
