import { useEffect, useState, type FormEvent } from 'react'
import type {
  AppSettings,
  KickConnectRequest,
  PlatformStatus,
  ServerInfo,
  TtsProviderId,
  TunnelStatus,
  VoiceDescriptor,
  VoiceSettings
} from '@shared/types'
import { Icon } from '@renderer/components/Icon'
import { SectionHeading, StatusBadge } from '@renderer/components/Controls'
import { TunnelPanel } from '@renderer/components/TunnelPanel'
import { getErrorMessage, type Notify } from '@renderer/types'
import { choosePreferredVoice } from '@renderer/utils/voice-preferences'
import { copyText } from '@renderer/utils/clipboard'

interface SetupWizardPageProps {
  settings: AppSettings
  kickStatus: PlatformStatus
  serverInfo: ServerInfo | null
  tunnelStatus: TunnelStatus
  onSaveVoice: (patch: Partial<VoiceSettings>) => Promise<boolean>
  onConnect: (request: KickConnectRequest) => Promise<boolean>
  onTunnelChange: (status: TunnelStatus) => void
  onComplete: () => Promise<void>
  onOpenAdvanced: (tab: 'voz' | 'obs' | 'plataformas') => void
  notify: Notify
}

interface OutputDevice {
  id: string
  label: string
}

const steps = [
  { number: 1, title: 'Elige la voz', description: 'Local, privada y sin claves' },
  { number: 2, title: 'Conecta Kick', description: 'URL automática y credenciales' },
  { number: 3, title: 'Prepara OBS', description: 'Chat y audio en el directo' }
]

export function SetupWizardPage({
  settings,
  kickStatus,
  serverInfo,
  tunnelStatus,
  onSaveVoice,
  onConnect,
  onTunnelChange,
  onComplete,
  onOpenAdvanced,
  notify
}: SetupWizardPageProps): React.JSX.Element {
  const [step, setStep] = useState(1)
  const [voices, setVoices] = useState<VoiceDescriptor[]>([])
  const [devices, setDevices] = useState<OutputDevice[]>([])
  const [loadingVoices, setLoadingVoices] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [testBusy, setTestBusy] = useState(false)
  const [tested, setTested] = useState(false)
  const [channelSlug, setChannelSlug] = useState(settings.kick.channelSlug)
  const [clientId, setClientId] = useState(settings.kick.clientId)
  const [clientSecret, setClientSecret] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [finishing, setFinishing] = useState(false)

  const voice = settings.voice
  const isCloudProvider = voice.provider === 'azure' || voice.provider === 'openai'

  const loadVoices = async (): Promise<void> => {
    setLoadingVoices(true)
    setVoiceError(null)
    try {
      const result = await window.multichat.getVoices(voice.provider)
      const available = result.filter((item) => item.provider === voice.provider)
      setVoices(available)
      if (!available.some((item) => item.id === voice.voiceId)) {
        const preferred = choosePreferredVoice(available, voice.language)
        if (preferred) await onSaveVoice({ voiceId: preferred.id })
      }
    } catch (error) {
      setVoiceError(getErrorMessage(error))
    } finally {
      setLoadingVoices(false)
    }
  }

  useEffect(() => {
    setTested(false)
    void loadVoices()
  }, [voice.provider])

  useEffect(() => {
    const enumerate = async (): Promise<void> => {
      try {
        const available = await navigator.mediaDevices.enumerateDevices()
        setDevices(
          available
            .filter((device) => device.kind === 'audiooutput')
            .map((device, index) => ({
              id: device.deviceId,
              label: device.label || `Dispositivo de salida ${index + 1}`
            }))
        )
      } catch (error) {
        notify('error', `No se pudieron detectar las salidas de audio: ${getErrorMessage(error)}`)
      }
    }
    void enumerate()
  }, [notify])

  const changeProvider = async (provider: TtsProviderId): Promise<void> => {
    setVoices([])
    await onSaveVoice({ provider, voiceId: '' })
  }

  const changeLanguage = async (language: string): Promise<void> => {
    const matching = choosePreferredVoice(voices, language)
    await onSaveVoice({ language, ...(matching ? { voiceId: matching.id } : {}) })
    setTested(false)
  }

  const changeDevice = async (id: string): Promise<void> => {
    const selected = devices.find((device) => device.id === id)
    await onSaveVoice({
      outputDeviceId: id,
      outputDeviceLabel: id ? selected?.label ?? 'Dispositivo seleccionado' : 'Dispositivo predeterminado'
    })
  }

  const testVoice = async (): Promise<void> => {
    setTestBusy(true)
    try {
      await window.multichat.testVoice()
      setTested(true)
      notify('success', 'Prueba enviada. Si la oyes, tu voz y salida están listas.')
    } catch (error) {
      notify('error', `No se pudo probar la voz: ${getErrorMessage(error)}`)
    } finally {
      setTestBusy(false)
    }
  }

  const connect = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setFormError(null)
    if (!channelSlug.trim() || !clientId.trim()) {
      setFormError('Escribe el canal y el Client ID. El secreto solo es necesario la primera vez.')
      return
    }
    setConnecting(true)
    const success = await onConnect({
      channelSlug: channelSlug.trim(),
      clientId: clientId.trim(),
      clientSecret: clientSecret.trim()
    })
    setConnecting(false)
    if (success) setClientSecret('')
  }

  const copyOverlay = async (): Promise<void> => {
    if (!serverInfo?.overlayUrl) return
    try {
      await copyText(serverInfo.overlayUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
      notify('success', 'URL de OBS copiada.')
    } catch (error) {
      notify('error', `No se pudo copiar la URL: ${getErrorMessage(error)}`)
    }
  }

  const finish = async (): Promise<void> => {
    setFinishing(true)
    await onComplete()
    setFinishing(false)
  }

  return (
    <div className="page-stack setup-page">
      <SectionHeading
        eyebrow="Configuración guiada"
        title="Tu lector de chat, listo en tres pasos"
        description="Empezaremos con una voz local. Puedes omitir el asistente y volver a abrirlo cuando quieras."
        action={
          <button className="text-button" onClick={() => void finish()} type="button">
            Omitir asistente
          </button>
        }
      />

      <nav className="setup-steps" aria-label="Progreso de configuración">
        {steps.map((item) => (
          <button
            aria-current={step === item.number ? 'step' : undefined}
            className={`setup-step${step === item.number ? ' is-active' : ''}${step > item.number ? ' is-done' : ''}`}
            key={item.number}
            onClick={() => setStep(item.number)}
            type="button"
          >
            <span className="setup-step-number">
              {step > item.number ? <Icon name="check" size={17} /> : item.number}
            </span>
            <span>
              <strong>{item.title}</strong>
              <small>{item.description}</small>
            </span>
          </button>
        ))}
      </nav>

      {step === 1 ? (
        <section className="card setup-card">
          <div className="setup-card-heading">
            <span className="setup-hero-icon"><Icon name="voice" size={26} /></span>
            <div>
              <span className="eyebrow">Paso 1 de 3</span>
              <h3>¿Cómo quieres que suene el chat?</h3>
              <p>Windows moderno es gratuito, funciona sin internet y no envía los mensajes a ningún servicio.</p>
            </div>
          </div>

          <div className="setup-form-grid">
            <div className="field-group">
              <label htmlFor="setup-provider">Motor de voz</label>
              <select
                id="setup-provider"
                onChange={(event) => void changeProvider(event.currentTarget.value as TtsProviderId)}
                value={voice.provider}
              >
                <option value="windows-onecore">Windows moderno · recomendado</option>
                <option value="windows-sapi">Windows SAPI · compatibilidad</option>
                {voice.provider === 'azure' ? <option value="azure">Azure Speech · configurado</option> : null}
                {voice.provider === 'openai' ? <option value="openai">OpenAI · configurado</option> : null}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="setup-language">Idioma preferido</label>
              <select
                id="setup-language"
                onChange={(event) => void changeLanguage(event.currentTarget.value)}
                value={voice.language}
              >
                <option value="es-ES">Español (España)</option>
                <option value="es-MX">Español (México)</option>
                <option value="es-419">Español (Latinoamérica)</option>
                <option value="en-US">Inglés (Estados Unidos)</option>
                <option value="pt-BR">Portugués (Brasil)</option>
                <option value="auto">Automático</option>
              </select>
            </div>

            <div className="field-group setup-field-wide">
              <div className="field-label-row">
                <label htmlFor="setup-voice">Voz</label>
                <button className="text-button" disabled={loadingVoices} onClick={() => void loadVoices()} type="button">
                  <Icon className={loadingVoices ? 'spin' : undefined} name="refresh" size={15} />
                  Actualizar
                </button>
              </div>
              <select
                disabled={loadingVoices || voices.length === 0}
                id="setup-voice"
                onChange={(event) => {
                  setTested(false)
                  void onSaveVoice({ voiceId: event.currentTarget.value })
                }}
                value={voice.voiceId}
              >
                <option value="">Selecciona una voz</option>
                {voices.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} · {item.locale}</option>
                ))}
              </select>
              {voiceError ? <small className="field-error">{voiceError}</small> : null}
              {isCloudProvider ? (
                <small>Las claves de este proveedor se administran en el panel Voz.</small>
              ) : (
                <small>Se ha seleccionado automáticamente una voz de tu idioma cuando está disponible.</small>
              )}
            </div>

            <div className="field-group setup-field-wide">
              <label htmlFor="setup-device">¿Dónde quieres escucharla?</label>
              <select
                id="setup-device"
                onChange={(event) => void changeDevice(event.currentTarget.value)}
                value={voice.outputDeviceId}
              >
                <option value="">Dispositivo predeterminado de Windows</option>
                {devices.map((device) => (
                  <option key={device.id} value={device.id}>{device.label}</option>
                ))}
              </select>
              <small>Para oírla en OBS necesitarás elegir aquí un cable de audio virtual. Puedes hacerlo más tarde.</small>
            </div>

            <div className="slider-group setup-field-wide">
              <div className="field-label-row">
                <label htmlFor="setup-speed">Velocidad</label>
                <output>{voice.speed.toFixed(2)}×</output>
              </div>
              <input
                id="setup-speed"
                max="2"
                min="0.5"
                onChange={(event) => void onSaveVoice({ speed: Number(event.currentTarget.value) })}
                step="0.05"
                type="range"
                value={voice.speed}
              />
            </div>
          </div>

          <div className="setup-test-row">
            <button
              className={`button ${tested ? 'button-secondary' : 'button-primary'}`}
              disabled={testBusy || loadingVoices || !voice.voiceId}
              onClick={() => void testVoice()}
              type="button"
            >
              <Icon className={testBusy ? 'spin' : undefined} name={testBusy ? 'refresh' : tested ? 'check' : 'play'} size={18} />
              {testBusy ? 'Preparando audio…' : tested ? 'Probar de nuevo' : 'Escuchar una prueba'}
            </button>
            {tested ? <span className="success-copy"><Icon name="check" size={16} /> Prueba enviada al dispositivo seleccionado</span> : null}
            {isCloudProvider ? (
              <button className="text-button" onClick={() => onOpenAdvanced('voz')} type="button">
                Configurar clave en Voz <Icon name="chevron" size={14} />
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="setup-kick-grid">
          <div className="setup-kick-main">
            <TunnelPanel compact notify={notify} onChange={onTunnelChange} status={tunnelStatus} />

            <article className="card setup-card">
              <div className="card-heading">
                <div>
                  <span className="eyebrow">Tus credenciales</span>
                  <h3>Conecta tu canal de Kick</h3>
                </div>
                <StatusBadge state={kickStatus.state} />
              </div>

              <ol className="setup-inline-guide">
                <li><span>1</span><p>Abre el panel de desarrollador y crea una aplicación.</p></li>
                <li><span>2</span><p>Activa <strong>Webhooks</strong> y pega allí la URL completa generada arriba.</p></li>
                <li><span>3</span><p>Copia aquí los datos de la aplicación y conecta.</p></li>
              </ol>
              <a className="inline-link" href="https://kick.com/settings/developer" rel="noreferrer" target="_blank">
                Abrir Kick Developer <Icon name="external" size={15} />
              </a>

              <form className="form-stack setup-kick-form" onSubmit={(event) => void connect(event)}>
                <div className="field-group">
                  <label htmlFor="setup-channel">Canal</label>
                  <div className="input-prefix-wrap">
                    <span>kick.com/</span>
                    <input
                      autoComplete="off"
                      id="setup-channel"
                      onChange={(event) => setChannelSlug(event.currentTarget.value)}
                      placeholder="mi-canal"
                      spellCheck={false}
                      value={channelSlug}
                    />
                  </div>
                </div>
                <div className="field-group">
                  <label htmlFor="setup-client-id">Client ID</label>
                  <input
                    autoComplete="off"
                    id="setup-client-id"
                    onChange={(event) => setClientId(event.currentTarget.value)}
                    placeholder="Identificador de tu aplicación"
                    spellCheck={false}
                    value={clientId}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="setup-client-secret">Client Secret</label>
                  <input
                    autoComplete="new-password"
                    id="setup-client-secret"
                    onChange={(event) => setClientSecret(event.currentTarget.value)}
                    placeholder="Vacío si ya lo guardaste antes"
                    spellCheck={false}
                    type="password"
                    value={clientSecret}
                  />
                  <small>Se cifra en Windows. Nunca se incluye en la URL ni se muestra de nuevo.</small>
                </div>
                {formError ? <div className="inline-alert inline-alert-error"><Icon name="alert" size={18} /><span>{formError}</span></div> : null}
                {kickStatus.state === 'error' ? <div className="inline-alert inline-alert-error"><Icon name="alert" size={18} /><span>{kickStatus.detail}</span></div> : null}
                <button className="button button-primary" disabled={connecting || kickStatus.state === 'connected'} type="submit">
                  <Icon className={connecting ? 'spin' : undefined} name={connecting ? 'refresh' : 'link'} size={18} />
                  {connecting ? 'Conectando…' : kickStatus.state === 'connected' ? 'Kick conectado' : 'Conectar Kick'}
                </button>
              </form>
              {kickStatus.state === 'connected' ? (
                <div className="inline-alert inline-alert-success"><Icon name="check" size={18} /><span>{kickStatus.detail}</span></div>
              ) : null}
            </article>
          </div>

          <aside className="card setup-help-card">
            <Icon name="alert" size={22} />
            <h3>Un detalle importante</h3>
            <p>
              Conectar comprueba tus credenciales y crea la suscripción oficial. Para recibir mensajes también debes pegar la URL del túnel en Kick.
            </p>
            <p>Si reinicias el túnel y cambia la dirección, copia y actualiza la URL en Kick.</p>
          </aside>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="setup-obs-grid">
          <article className="card setup-card">
            <div className="setup-card-heading">
              <span className="setup-hero-icon"><Icon name="obs" size={26} /></span>
              <div>
                <span className="eyebrow">Paso 3 de 3</span>
                <h3>Añade el chat a una escena de OBS</h3>
                <p>Esta fuente es opcional: el lector de voz funciona aunque no muestres los mensajes.</p>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="setup-overlay-url">URL de Browser Source</label>
              <div className="url-field">
                <Icon name="link" size={17} />
                <input id="setup-overlay-url" readOnly value={serverInfo?.overlayUrl ?? ''} />
                <button className="button button-primary button-compact" disabled={!serverInfo?.overlayUrl} onClick={() => void copyOverlay()} type="button">
                  <Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'Copiada' : 'Copiar URL'}
                </button>
              </div>
            </div>

            <ol className="setup-inline-guide">
              <li><span>1</span><p>En OBS abre <strong>Fuentes → + → Navegador</strong>.</p></li>
              <li><span>2</span><p>Pega la URL copiada y usa <strong>800 × 450</strong> como tamaño inicial.</p></li>
              <li><span>3</span><p>Desactiva el audio de esta fuente: la voz ya sale por el dispositivo elegido.</p></li>
            </ol>
            <button className="text-button" onClick={() => onOpenAdvanced('obs')} type="button">
              Personalizar colores y apariencia <Icon name="chevron" size={14} />
            </button>
          </article>

          <article className="card setup-card">
            <span className="eyebrow">Audio en el directo</span>
            <h3>Solo si quieres que OBS emita la voz</h3>
            <p>
              Instala un cable virtual, selecciona su entrada como salida en MultiChat y captura su salida como fuente de audio en OBS.
            </p>
            <div className="device-summary">
              <Icon name="device" size={20} />
              <div><span>Salida actual</span><strong>{voice.outputDeviceLabel}</strong></div>
            </div>
            <a className="inline-link" href="https://vb-audio.com/Cable/" rel="noreferrer" target="_blank">
              Descargar VB-Cable <Icon name="external" size={15} />
            </a>
            <button className="text-button" onClick={() => onOpenAdvanced('voz')} type="button">
              Cambiar dispositivo de salida <Icon name="chevron" size={14} />
            </button>
          </article>

          <article className="card setup-ready-card">
            <span className="eyebrow">Resumen</span>
            <h3>Tu configuración</h3>
            <div className={voice.voiceId ? 'is-ready' : ''}><Icon name={voice.voiceId ? 'check' : 'alert'} size={17} /><span>Voz: {voice.voiceId ? 'seleccionada' : 'pendiente'}</span></div>
            <div className={kickStatus.state === 'connected' ? 'is-ready' : ''}><Icon name={kickStatus.state === 'connected' ? 'check' : 'alert'} size={17} /><span>Kick: {kickStatus.state === 'connected' ? 'conectado' : 'pendiente'}</span></div>
            <div className={tunnelStatus.state === 'running' ? 'is-ready' : ''}><Icon name={tunnelStatus.state === 'running' ? 'check' : 'alert'} size={17} /><span>Túnel: {tunnelStatus.state === 'running' ? 'activo' : 'pendiente'}</span></div>
            <small>Puedes terminar aunque dejes Kick u OBS para más tarde.</small>
          </article>
        </section>
      ) : null}

      <div className="setup-footer">
        <button className="button button-secondary" disabled={step === 1 || finishing} onClick={() => setStep((current) => Math.max(1, current - 1))} type="button">
          Anterior
        </button>
        <span>Paso {step} de 3 · Los cambios se guardan automáticamente</span>
        {step < 3 ? (
          <button className="button button-primary" onClick={() => setStep((current) => Math.min(3, current + 1))} type="button">
            {step === 2 && kickStatus.state !== 'connected' ? 'Continuar y configurar Kick después' : 'Continuar'}
            <Icon name="chevron" size={16} />
          </button>
        ) : (
          <button className="button button-primary" disabled={finishing} onClick={() => void finish()} type="button">
            <Icon name="check" size={17} /> {finishing ? 'Guardando…' : 'Terminar y abrir MultiChat'}
          </button>
        )}
      </div>
    </div>
  )
}
