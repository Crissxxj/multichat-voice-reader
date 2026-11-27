import { useState } from 'react'
import type { OverlaySettings, ServerInfo } from '@shared/types'
import { Icon } from '@renderer/components/Icon'
import { SectionHeading, Toggle } from '@renderer/components/Controls'
import { getErrorMessage, type Notify } from '@renderer/types'
import { copyText } from '@renderer/utils/clipboard'

interface ObsPageProps {
  serverInfo: ServerInfo | null
  overlay: OverlaySettings
  onSave: (patch: Partial<OverlaySettings>) => Promise<boolean>
  onServerInfoChange: (serverInfo: ServerInfo) => void
  notify: Notify
}

const fontFamilies = [
  { value: 'Inter, Segoe UI, sans-serif', label: 'Inter / Segoe UI' },
  { value: 'Segoe UI, sans-serif', label: 'Segoe UI' },
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: 'Verdana, sans-serif', label: 'Verdana' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: 'Consolas, monospace', label: 'Consolas' }
]

export function ObsPage({
  serverInfo,
  overlay,
  onSave,
  onServerInfoChange,
  notify
}: ObsPageProps): React.JSX.Element {
  const [busy, setBusy] = useState<'server' | 'rotate' | 'copy-overlay' | 'copy-webhook' | null>(
    null
  )
  const [copied, setCopied] = useState<'overlay' | 'webhook' | null>(null)

  const getServerInfo = async (): Promise<void> => {
    setBusy('server')
    try {
      const info = await window.multichat.getServerInfo()
      onServerInfoChange(info)
      notify('success', 'Datos del servidor actualizados.')
    } catch (error) {
      notify('error', `No se pudo obtener la información del servidor: ${getErrorMessage(error)}`)
    } finally {
      setBusy(null)
    }
  }

  const rotateToken = async (): Promise<void> => {
    setBusy('rotate')
    try {
      const info = await window.multichat.rotateOverlayToken()
      onServerInfoChange(info)
      notify('success', 'El token del overlay se ha rotado. Actualiza la fuente de OBS.')
    } catch (error) {
      notify('error', `No se pudo rotar el token: ${getErrorMessage(error)}`)
    } finally {
      setBusy(null)
    }
  }

  const copyUrl = async (value: string, kind: 'overlay' | 'webhook'): Promise<void> => {
    if (!value) return
    setBusy(kind === 'overlay' ? 'copy-overlay' : 'copy-webhook')
    try {
      await copyText(value)
      setCopied(kind)
      window.setTimeout(() => setCopied((current) => (current === kind ? null : current)), 2200)
      notify('success', 'URL copiada al portapapeles.')
    } catch (error) {
      notify('error', `No se pudo copiar la URL: ${getErrorMessage(error)}`)
    } finally {
      setBusy(null)
    }
  }

  const webhookUrl = serverInfo
    ? `http://127.0.0.1:${serverInfo.webhookPort}${serverInfo.webhookPath}`
    : ''

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Integración"
        title="OBS"
        description="Configura la fuente Browser Source, su apariencia y la salida de audio sin eco."
      />

      <section className="obs-layout">
        <article className="card browser-source-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Browser Source</span>
              <h3>URL del overlay</h3>
            </div>
            <span className="live-badge">
              <span /> Servidor local
            </span>
          </div>

          <p className="card-lead">
            Añade esta URL como fuente Browser Source en OBS. El token limita quién puede abrir el overlay.
          </p>

          <div className="url-field">
            <Icon name="link" size={18} />
            <input
              aria-label="URL de Browser Source"
              readOnly
              spellCheck={false}
              value={serverInfo?.overlayUrl ?? ''}
            />
            <button
              className="button button-primary button-compact"
              disabled={!serverInfo?.overlayUrl || busy !== null}
              onClick={() => void copyUrl(serverInfo?.overlayUrl ?? '', 'overlay')}
              type="button"
            >
              <Icon name={copied === 'overlay' ? 'check' : 'copy'} size={16} />
              {copied === 'overlay' ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <div className="webhook-url-block">
            <div className="field-label-row">
              <span className="field-label">Webhook local de Kick</span>
              <small>Destino al que debe reenviar tu túnel HTTPS público</small>
            </div>
            <div className="url-field secondary-url-field">
              <Icon name="server" size={17} />
              <input aria-label="URL del webhook de Kick" readOnly value={webhookUrl} />
              <button
                className="button button-secondary button-compact"
                disabled={!webhookUrl || busy !== null}
                onClick={() => void copyUrl(webhookUrl, 'webhook')}
                type="button"
              >
                <Icon name={copied === 'webhook' ? 'check' : 'copy'} size={15} />
                {copied === 'webhook' ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="obs-instructions">
            <div>
              <span>1</span>
              <p>En OBS, abre <strong>Fuentes → + → Browser</strong>.</p>
            </div>
            <div>
              <span>2</span>
              <p>Pega la URL y usa <strong>800 × 450</strong> como tamaño inicial.</p>
            </div>
            <div>
              <span>3</span>
              <p>Mantén activado <strong>Actualizar navegador cuando memorable</strong>.</p>
            </div>
          </div>

          <div className="server-facts">
            <div>
              <span>Puerto</span>
              <strong>{serverInfo?.port ?? '—'}</strong>
            </div>
            <div>
              <span>Webhook</span>
              <strong>{serverInfo?.webhookPath ?? '—'}</strong>
            </div>
            <div>
              <span>Base local</span>
              <strong>{serverInfo?.localBaseUrl ?? '—'}</strong>
            </div>
          </div>

          <div className="button-row">
            <button
              className="button button-secondary"
              disabled={busy !== null}
              onClick={() => void getServerInfo()}
              type="button"
            >
              <Icon className={busy === 'server' ? 'spin' : undefined} name="refresh" size={17} />
              Obtener datos
            </button>
            <button
              className="button button-warning"
              disabled={busy !== null || !serverInfo}
              onClick={() => void rotateToken()}
              type="button"
            >
              <Icon className={busy === 'rotate' ? 'spin' : undefined} name="rotate" size={17} />
              Rotar token
            </button>
          </div>
          <small className="security-note">
            Al rotar el token, la URL anterior dejará de funcionar y tendrás que copiarla de nuevo.
          </small>
        </article>

        <article className="card appearance-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Estilo</span>
              <h3>Apariencia</h3>
            </div>
            <span className="metric-icon metric-icon-violet">
              <Icon name="settings" size={20} />
            </span>
          </div>

          <div className="field-group">
            <label htmlFor="overlay-font">Tipografía</label>
            <select
              id="overlay-font"
              onChange={(event) => void onSave({ fontFamily: event.currentTarget.value })}
              value={overlay.fontFamily}
            >
              {!fontFamilies.some((font) => font.value === overlay.fontFamily) ? (
                <option value={overlay.fontFamily}>{overlay.fontFamily}</option>
              ) : null}
              {fontFamilies.map((font) => (
                <option key={font.value} value={font.value}>
                  {font.label}
                </option>
              ))}
            </select>
          </div>

          <div className="slider-group">
            <div className="field-label-row">
              <label htmlFor="overlay-font-size">Tamaño de texto</label>
              <output>{overlay.fontSize} px</output>
            </div>
            <input
              id="overlay-font-size"
              max="96"
              min="10"
              onChange={(event) => void onSave({ fontSize: Number(event.currentTarget.value) })}
              step="1"
              type="range"
              value={overlay.fontSize}
            />
          </div>

          <div className="color-grid">
            <div className="field-group">
              <label htmlFor="overlay-text-color">Color del texto</label>
              <div className="color-input">
                <input
                  id="overlay-text-color"
                  onChange={(event) => void onSave({ textColor: event.currentTarget.value })}
                  type="color"
                  value={overlay.textColor}
                />
                <span>{overlay.textColor.toUpperCase()}</span>
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="overlay-background-color">Color de fondo</label>
              <div className="color-input">
                <input
                  id="overlay-background-color"
                  onChange={(event) => void onSave({ backgroundColor: event.currentTarget.value })}
                  type="color"
                  value={overlay.backgroundColor}
                />
                <span>{overlay.backgroundColor.toUpperCase()}</span>
              </div>
            </div>
          </div>

          <div className="slider-group">
            <div className="field-label-row">
              <label htmlFor="overlay-opacity">Opacidad del fondo</label>
              <output>{Math.round(overlay.backgroundOpacity * 100)}%</output>
            </div>
            <input
              id="overlay-opacity"
              max="1"
              min="0"
              onChange={(event) => void onSave({ backgroundOpacity: Number(event.currentTarget.value) })}
              step="0.01"
              type="range"
              value={overlay.backgroundOpacity}
            />
          </div>

          <div className="slider-group">
            <div className="field-label-row">
              <label htmlFor="overlay-max-messages">Mensajes visibles</label>
              <output>{overlay.maxMessages}</output>
            </div>
            <input
              id="overlay-max-messages"
              max="50"
              min="1"
              onChange={(event) => void onSave({ maxMessages: Number(event.currentTarget.value) })}
              step="1"
              type="range"
              value={overlay.maxMessages}
            />
          </div>

          <div className="settings-list settings-list-bordered">
            <Toggle
              checked={overlay.showUsername}
              description="Muestra el nombre del usuario antes de cada mensaje."
              label="Mostrar usuario"
              onChange={(showUsername) => onSave({ showUsername })}
            />
            <Toggle
              checked={overlay.showPlatform}
              description="Añade el logotipo y el nombre de Kick o TikTok a cada mensaje."
              label="Mostrar logo y plataforma"
              onChange={(showPlatform) => onSave({ showPlatform })}
            />
          </div>
        </article>
      </section>

      <section className="cable-grid">
        <article className="card cable-card">
          <span className="step-number">01</span>
          <div>
            <span className="eyebrow">Salida de audio</span>
            <h3>Cable virtual</h3>
            <p>
              Instala un cable de audio virtual y selecciona <strong>Cable Output</strong> como
              dispositivo de salida en MultiChat. En OBS, captura esa entrada como fuente de audio.
            </p>
            <a
              className="inline-link"
              href="https://vb-audio.com/Cable/"
              rel="noreferrer"
              target="_blank"
            >
              Guía de VB-Cable
              <Icon name="external" size={15} />
            </a>
          </div>
        </article>

        <article className="card cable-card">
          <span className="step-number">02</span>
          <div>
            <span className="eyebrow">Prevención de eco</span>
            <h3>No monitors en OBS</h3>
            <p>
              Si escuchas la voz por el mismo micrófono que captura OBS, la rerevocación es
              inevitable. Usa auriculares o separa la captura y la monitoredización.
            </p>
            <div className="anti-echo-check">
              <Icon name="check" size={16} />
              Usa auriculares durante la transmisión
            </div>
          </div>
        </article>
      </section>
    </div>
  )
}
