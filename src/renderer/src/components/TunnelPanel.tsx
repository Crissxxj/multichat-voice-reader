import { useState } from 'react'
import type { TunnelStatus } from '@shared/types'
import { Icon } from '@renderer/components/Icon'
import { getErrorMessage, type Notify } from '@renderer/types'
import { copyText } from '@renderer/utils/clipboard'

interface TunnelPanelProps {
  status: TunnelStatus
  onChange: (status: TunnelStatus) => void
  notify: Notify
  compact?: boolean
}

const stateLabels: Record<TunnelStatus['state'], string> = {
  stopped: 'Detenido',
  downloading: 'Descargando',
  starting: 'Iniciando',
  running: 'Activo',
  error: 'Necesita atención'
}

export function TunnelPanel({
  status,
  onChange,
  notify,
  compact = false
}: TunnelPanelProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const starting = status.state === 'downloading' || status.state === 'starting'

  const start = async (): Promise<void> => {
    setBusy(true)
    try {
      const next = await window.multichat.startTunnel()
      onChange(next)
      if (next.state === 'running') {
        notify('success', 'La conexión HTTPS está lista. Ya puedes copiar la URL para Kick.')
      }
    } catch (error) {
      notify('error', `No se pudo iniciar el túnel: ${getErrorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  const stop = async (): Promise<void> => {
    setBusy(true)
    try {
      onChange(await window.multichat.stopTunnel())
      notify('success', 'El túnel se ha detenido.')
    } catch (error) {
      notify('error', `No se pudo detener el túnel: ${getErrorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  const copyWebhook = async (): Promise<void> => {
    if (!status.webhookUrl) return
    try {
      await copyText(status.webhookUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
      notify('success', 'URL completa del webhook copiada. Pégala en Kick.')
    } catch (error) {
      notify('error', `No se pudo copiar la URL: ${getErrorMessage(error)}`)
    }
  }

  return (
    <article className={`card tunnel-card${compact ? ' tunnel-card-compact' : ''}`}>
      <div className="card-heading">
        <div>
          <span className="eyebrow">Cloudflare Tunnel</span>
          <h3>Conexión HTTPS automática</h3>
        </div>
        <span className={`tunnel-state tunnel-state-${status.state}`}>
          <span /> {stateLabels[status.state]}
        </span>
      </div>

      <p className="card-lead">
        Crea la dirección pública que Kick necesita para entregar el chat. No requiere una cuenta de Cloudflare.
      </p>

      <div className={`inline-alert ${status.state === 'error' ? 'inline-alert-error' : 'inline-alert-info'}`}>
        <Icon name={status.state === 'running' ? 'check' : status.state === 'error' ? 'alert' : 'server'} size={18} />
        <span>{status.detail}</span>
      </div>

      {status.webhookUrl ? (
        <div className="field-group">
          <label htmlFor={compact ? 'wizard-webhook-url' : 'platform-webhook-url'}>
            URL que debes pegar en Kick
          </label>
          <div className="url-field">
            <Icon name="link" size={17} />
            <input
              aria-label="URL pública completa del webhook de Kick"
              id={compact ? 'wizard-webhook-url' : 'platform-webhook-url'}
              readOnly
              value={status.webhookUrl}
            />
            <button
              className="button button-primary button-compact"
              onClick={() => void copyWebhook()}
              type="button"
            >
              <Icon name={copied ? 'check' : 'copy'} size={16} />
              {copied ? 'Copiada' : 'Copiar URL'}
            </button>
          </div>
          <small>Incluye automáticamente la ruta secreta. No añadas ningún texto al pegarla.</small>
        </div>
      ) : null}

      <div className="button-row">
        {status.state === 'running' ? (
          <button className="button button-secondary" disabled={busy} onClick={() => void stop()} type="button">
            <Icon name="close" size={17} />
            Detener túnel
          </button>
        ) : (
          <button
            className="button button-primary"
            disabled={busy || starting}
            onClick={() => void start()}
            type="button"
          >
            <Icon className={starting ? 'spin' : undefined} name={starting ? 'refresh' : 'link'} size={17} />
            {starting ? 'Preparando conexión…' : status.state === 'error' ? 'Reintentar túnel' : 'Crear conexión HTTPS'}
          </button>
        )}
      </div>

      <small className="security-note">
        La primera vez se descarga el ejecutable oficial y se verifica su SHA-256. La dirección es temporal y cambia al crear un túnel nuevo; mantenlo activo durante el directo.
      </small>
    </article>
  )
}
