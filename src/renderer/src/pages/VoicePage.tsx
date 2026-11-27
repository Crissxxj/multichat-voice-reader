import { useEffect, useMemo, useState } from 'react'
import type { TtsProviderId, VoiceDescriptor, VoiceSettings } from '@shared/types'
import { Icon } from '@renderer/components/Icon'
import { SectionHeading } from '@renderer/components/Controls'
import { getErrorMessage, type Notify } from '@renderer/types'
import { choosePreferredVoice } from '@renderer/utils/voice-preferences'

type SinkCapableMediaElement = {
  setSinkId?: (sinkId: string) => Promise<void>
}

interface VoicePageProps {
  voice: VoiceSettings
  onSave: (patch: Partial<VoiceSettings>) => Promise<boolean>
  notify: Notify
  sinkError: string | null
  playbackError: string | null
}

interface OutputDevice {
  id: string
  label: string
}

const languages = [
  { value: 'auto', label: 'Automático' },
  { value: 'es-ES', label: 'Español (España)' },
  { value: 'es-MX', label: 'Español (México)' },
  { value: 'es-419', label: 'Español (Latinoamérica)' },
  { value: 'en-US', label: 'Inglés (Estados Unidos)' },
  { value: 'en-GB', label: 'Inglés (Reino Unido)' },
  { value: 'fr-FR', label: 'Francés (Francia)' },
  { value: 'de-DE', label: 'Alemán (Alemania)' },
  { value: 'it-IT', label: 'Italiano (Italia)' },
  { value: 'pt-BR', label: 'Portugués (Brasil)' }
]

const providerLabels: Record<TtsProviderId, string> = {
  'windows-onecore': 'Windows moderno',
  'windows-sapi': 'Windows SAPI',
  azure: 'Azure Speech',
  openai: 'OpenAI'
}

function supportsSinkId(): boolean {
  return typeof (HTMLMediaElement.prototype as unknown as SinkCapableMediaElement).setSinkId === 'function'
}

export function VoicePage({
  voice,
  onSave,
  notify,
  sinkError,
  playbackError
}: VoicePageProps): React.JSX.Element {
  const [voices, setVoices] = useState<VoiceDescriptor[]>([])
  const [loadingVoices, setLoadingVoices] = useState(false)
  const [voicesError, setVoicesError] = useState<string | null>(null)
  const [devices, setDevices] = useState<OutputDevice[]>([])
  const [loadingDevices, setLoadingDevices] = useState(false)
  const [devicesError, setDevicesError] = useState<string | null>(null)
  const [openAiKey, setOpenAiKey] = useState('')
  const [azureKey, setAzureKey] = useState('')
  const [azureRegion, setAzureRegion] = useState(voice.azureRegion)
  const [keyBusy, setKeyBusy] = useState(false)
  const [testBusy, setTestBusy] = useState(false)
  const sinkSupported = useMemo(() => supportsSinkId(), [])

  const loadVoices = async (provider: TtsProviderId): Promise<void> => {
    setLoadingVoices(true)
    setVoicesError(null)
    try {
      const result = await window.multichat.getVoices(provider)
      const available = result.filter((descriptor) => descriptor.provider === provider)
      setVoices(available)
      if (!available.some((descriptor) => descriptor.id === voice.voiceId)) {
        const preferred = choosePreferredVoice(available, voice.language)
        if (preferred) await onSave({ voiceId: preferred.id })
      }
    } catch (error) {
      const message = getErrorMessage(error)
      setVoicesError(message)
      notify('error', `No se pudieron cargar las voces: ${message}`)
    } finally {
      setLoadingVoices(false)
    }
  }

  useEffect(() => {
    setVoices([])
    void loadVoices(voice.provider)
  }, [voice.provider])

  useEffect(() => {
    setAzureRegion(voice.azureRegion)
  }, [voice.azureRegion])

  const enumerateOutputDevices = async (): Promise<void> => {
    setLoadingDevices(true)
    setDevicesError(null)
    try {
      if (!navigator.mediaDevices?.enumerateDevices) {
        throw new Error('enumerateDevices no está disponible en este dispositivo.')
      }
      const available = await navigator.mediaDevices.enumerateDevices()
      const outputDevices = available
        .filter((device) => device.kind === 'audiooutput')
        .map((device, index) => ({
          id: device.deviceId,
          label: device.label || `Dispositivo de salida ${index + 1}`
        }))
      setDevices(outputDevices)
      if (outputDevices.length === 0) {
        setDevicesError('Windows no ha devuelto dispositivos de salida de audio.')
      }
    } catch (error) {
      const message = getErrorMessage(error)
      setDevicesError(message)
      notify('error', `No se pudieron detectar los dispositivos: ${message}`)
    } finally {
      setLoadingDevices(false)
    }
  }

  useEffect(() => {
    void enumerateOutputDevices()
  }, [])

  const changeProvider = async (provider: TtsProviderId): Promise<void> => {
    await onSave({ provider, voiceId: '' })
  }

  const changeDevice = async (id: string): Promise<void> => {
    const selected = devices.find((device) => device.id === id)
    const outputDeviceLabel = id
      ? selected?.label ?? devices.find((device) => device.id === voice.outputDeviceId)?.label ?? 'Dispositivo seleccionado'
      : 'Dispositivo predeterminado'
    await onSave({ outputDeviceId: id, outputDeviceLabel })
  }

  const changeLanguage = async (language: string): Promise<void> => {
    const matchingVoice = voices.find((descriptor) => {
      const locale = descriptor.locale.toLocaleLowerCase('en-US')
      const requested = language.toLocaleLowerCase('en-US')
      const base = requested.split('-')[0] ?? requested
      return locale === requested || locale.startsWith(`${base}-`)
    })
    await onSave({
      language,
      ...(matchingVoice ? { voiceId: matchingVoice.id } : {})
    })
    if (!matchingVoice && voice.provider === 'windows-sapi') {
      notify('info', 'No hay una voz instalada para ese idioma; se usará la voz seleccionada.')
    }
  }

  const testVoice = async (): Promise<void> => {
    setTestBusy(true)
    try {
      await window.multichat.testVoice()
      notify('success', 'La prueba de voz se ha enviado al reproductor.')
    } catch (error) {
      notify('error', `No se pudo probar la voz: ${getErrorMessage(error)}`)
    } finally {
      setTestBusy(false)
    }
  }

  const saveOpenAiKey = async (clear: boolean): Promise<void> => {
    setKeyBusy(true)
    try {
      await window.multichat.setOpenAiKey(clear ? '' : openAiKey.trim())
      setOpenAiKey('')
      notify('success', clear ? 'La clave de OpenAI se ha eliminado.' : 'La clave de OpenAI se ha guardado.')
    } catch (error) {
      notify('error', `No se pudo guardar la clave: ${getErrorMessage(error)}`)
    } finally {
      setKeyBusy(false)
    }
  }

  const saveAzureSettings = async (clear: boolean): Promise<void> => {
    setKeyBusy(true)
    try {
      if (clear) {
        await window.multichat.setAzureKey('')
        notify('success', 'La clave de Azure se ha eliminado.')
        return
      }
      const region = azureRegion.trim().toLocaleLowerCase('en-US')
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(region)) {
        throw new Error('Indica una región válida, por ejemplo westeurope.')
      }
      if (azureKey.trim()) await window.multichat.setAzureKey(azureKey.trim())
      const saved = await onSave({ azureRegion: region })
      if (!saved) return
      setAzureKey('')
      await loadVoices('azure')
      notify('success', 'La configuración de Azure se ha guardado.')
    } catch (error) {
      notify('error', `No se pudo configurar Azure: ${getErrorMessage(error)}`)
    } finally {
      setKeyBusy(false)
    }
  }

  const currentDeviceMissing =
    voice.outputDeviceId !== '' && !devices.some((device) => device.id === voice.outputDeviceId)

  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Síntesis de voz"
        title="Voz"
        description="Elige el motor, la voz y el dispositivo donde se escuchará el chat."
      />

      {playbackError || sinkError ? (
        <div className="inline-alert inline-alert-error">
          <Icon name="alert" size={18} />
          <span>{playbackError ?? sinkError}</span>
        </div>
      ) : null}

      <section className="voice-layout">
        <article className="card voice-settings-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Motor de voz</span>
              <h3>Proveedor y voz</h3>
            </div>
            <span className="provider-pill">{providerLabels[voice.provider]}</span>
          </div>

          <div className="field-group">
            <label htmlFor="tts-provider">Proveedor</label>
            <select
              id="tts-provider"
              onChange={(event) => void changeProvider(event.currentTarget.value as TtsProviderId)}
              value={voice.provider}
            >
              <option value="windows-onecore">Windows moderno (local, recomendado)</option>
              <option value="windows-sapi">Windows SAPI (local, compatibilidad)</option>
              <option value="azure">Azure Speech (neural, opcional)</option>
              <option value="openai">OpenAI (opcional)</option>
            </select>
            <small>
              Las voces de Windows son privadas y no necesitan clave. Azure y OpenAI son opcionales y envían el texto a su proveedor.
            </small>
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="voice-select">Voz</label>
              <button
                className="text-button"
                disabled={loadingVoices}
                onClick={() => void loadVoices(voice.provider)}
                type="button"
              >
                <Icon className={loadingVoices ? 'spin' : undefined} name="refresh" size={15} />
                {loadingVoices ? 'Cargando…' : 'Actualizar'}
              </button>
            </div>
            <select
              disabled={loadingVoices || voices.length === 0}
              id="voice-select"
              onChange={(event) => void onSave({ voiceId: event.currentTarget.value })}
              value={voice.voiceId}
            >
              <option value="">Selecciona una voz</option>
              {voices.map((descriptor) => (
                <option key={`${descriptor.provider}:${descriptor.id}`} value={descriptor.id}>
                  {descriptor.name} · {descriptor.locale}
                  {descriptor.gender ? ` · ${descriptor.gender}` : ''}
                </option>
              ))}
            </select>
            {voicesError ? <small className="field-error">{voicesError}</small> : null}
            {!voicesError && voices.length === 0 && !loadingVoices ? (
              <small>No se encontraron voces para este proveedor. Revisa su configuración o instala una voz en Windows.</small>
            ) : null}
          </div>

          <div className="field-group">
            <label htmlFor="voice-language">Idioma</label>
            <select
              id="voice-language"
              onChange={(event) => void changeLanguage(event.currentTarget.value)}
              value={voice.language}
            >
              {languages.map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </select>
          </div>

          <div className="slider-group">
            <div className="field-label-row">
              <label htmlFor="voice-speed">Velocidad</label>
              <output>{voice.speed.toFixed(2)}×</output>
            </div>
            <input
              id="voice-speed"
              max="2"
              min="0.5"
              onChange={(event) => void onSave({ speed: Number(event.currentTarget.value) })}
              step="0.05"
              type="range"
              value={voice.speed}
            />
            <div className="range-scale">
              <span>Lenta</span>
              <span>Normal</span>
              <span>Rápida</span>
            </div>
          </div>

          <div className="slider-group">
            <div className="field-label-row">
              <label htmlFor="voice-volume">Volumen</label>
              <output>{Math.round(voice.volume * 100)}%</output>
            </div>
            <input
              id="voice-volume"
              max="1"
              min="0"
              onChange={(event) => void onSave({ volume: Number(event.currentTarget.value) })}
              step="0.05"
              type="range"
              value={voice.volume}
            />
            <div className="range-scale">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>

          <button
            className="button button-primary test-voice-button"
            disabled={testBusy || loadingVoices}
            onClick={() => void testVoice()}
            type="button"
          >
            <Icon name={testBusy ? 'refresh' : 'play'} className={testBusy ? 'spin' : undefined} size={18} />
            {testBusy ? 'Preparando prueba…' : 'Probar voz'}
          </button>
        </article>

        <div className="voice-side-stack">
          <article className="card device-card">
            <div className="card-heading">
              <div>
                <span className="eyebrow">Salida</span>
                <h3>Dispositivo de audio</h3>
              </div>
              <span className={`capability-badge ${sinkSupported ? 'is-ok' : 'is-warning'}`}>
                {sinkSupported ? 'setSinkId disponible' : 'setSinkId no disponible'}
              </span>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="output-device">Dispositivo de salida</label>
                <button
                  className="text-button"
                  disabled={loadingDevices}
                  onClick={() => void enumerateOutputDevices()}
                  type="button"
                >
                  <Icon className={loadingDevices ? 'spin' : undefined} name="refresh" size={15} />
                  Actualizar
                </button>
              </div>
              <select
                id="output-device"
                onChange={(event) => void changeDevice(event.currentTarget.value)}
                value={voice.outputDeviceId}
              >
                <option value="">Dispositivo predeterminado</option>
                {currentDeviceMissing ? (
                  <option value={voice.outputDeviceId}>
                    {voice.outputDeviceLabel || 'Dispositivo guardado (no detectado)'}
                  </option>
                ) : null}
                {devices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.label}
                  </option>
                ))}
              </select>
              {devicesError ? <small className="field-error">{devicesError}</small> : null}
              <small>
                Si el dispositivo no está disponible, la reproducción continuará en la salida predeterminada.
              </small>
            </div>

            <div className="field-group">
              <span className="field-label">Modo de salida</span>
              <div className="mode-selector">
                <label className={voice.outputMode === 'private' ? 'is-selected' : ''}>
                  <input
                    checked={voice.outputMode === 'private'}
                    name="output-mode"
                    onChange={() => void onSave({ outputMode: 'private' })}
                    type="radio"
                    value="private"
                  />
                  <span className="mode-icon">
                    <Icon name="volume" size={19} />
                  </span>
                  <span>
                    <strong>Privado</strong>
                    <small>Solo en tus auriculares</small>
                  </span>
                </label>
                <label className={voice.outputMode === 'broadcast' ? 'is-selected' : ''}>
                  <input
                    checked={voice.outputMode === 'broadcast'}
                    name="output-mode"
                    onChange={() => void onSave({ outputMode: 'broadcast' })}
                    type="radio"
                    value="broadcast"
                  />
                  <span className="mode-icon">
                    <Icon name="device" size={19} />
                  </span>
                  <span>
                    <strong>Directo</strong>
                    <small>Preparado para OBS</small>
                  </span>
                </label>
              </div>
              <small>
                La ruta real la controla Windows mediante el dispositivo seleccionado; este perfil
                indica la intención de uso.
              </small>
            </div>
          </article>

          {voice.provider === 'openai' ? (
            <article className="card api-key-card">
              <div className="card-heading">
                <div>
                  <span className="eyebrow">Opcional</span>
                  <h3>Clave de OpenAI</h3>
                </div>
                <span className="metric-icon metric-icon-violet">
                  <Icon name="key" size={20} />
                </span>
              </div>
              <p>Se conserva cifrada en el almacén seguro de Windows y nunca vuelve a mostrarse.</p>
              <div className="key-actions">
                <input
                  autoComplete="off"
                  onChange={(event) => setOpenAiKey(event.currentTarget.value)}
                  placeholder="sk-…"
                  spellCheck={false}
                  type="password"
                  value={openAiKey}
                />
                <button
                  className="button button-secondary"
                  disabled={keyBusy || !openAiKey.trim()}
                  onClick={() => void saveOpenAiKey(false)}
                  type="button"
                >
                  Guardar clave
                </button>
              </div>
              <button
                className="text-button text-button-danger"
                disabled={keyBusy}
                onClick={() => void saveOpenAiKey(true)}
                type="button"
              >
                <Icon name="trash" size={15} />
                Eliminar clave guardada
              </button>
            </article>
          ) : null}

          {voice.provider === 'azure' ? (
            <article className="card api-key-card">
              <div className="card-heading">
                <div>
                  <span className="eyebrow">Voces neurales</span>
                  <h3>Tu recurso de Azure Speech</h3>
                </div>
                <span className="metric-icon metric-icon-violet">
                  <Icon name="key" size={20} />
                </span>
              </div>
              <p>
                Usa la clave y la región de tu propio recurso. El texto se envía a Microsoft solo al sintetizar.
              </p>
              <div className="field-group">
                <label htmlFor="azure-region">Región</label>
                <input
                  autoComplete="off"
                  id="azure-region"
                  onChange={(event) => setAzureRegion(event.currentTarget.value)}
                  placeholder="westeurope"
                  spellCheck={false}
                  value={azureRegion}
                />
                <small>La encontrarás junto a las claves del recurso en Azure.</small>
              </div>
              <div className="field-group">
                <label htmlFor="azure-key">Clave de Azure</label>
                <input
                  autoComplete="new-password"
                  id="azure-key"
                  onChange={(event) => setAzureKey(event.currentTarget.value)}
                  placeholder="Se guarda cifrada en Windows"
                  spellCheck={false}
                  type="password"
                  value={azureKey}
                />
              </div>
              <div className="button-row">
                <button
                  className="button button-secondary"
                  disabled={keyBusy || !azureRegion.trim()}
                  onClick={() => void saveAzureSettings(false)}
                  type="button"
                >
                  Guardar y cargar voces
                </button>
                <button
                  className="text-button text-button-danger"
                  disabled={keyBusy}
                  onClick={() => void saveAzureSettings(true)}
                  type="button"
                >
                  <Icon name="trash" size={15} />
                  Eliminar clave
                </button>
              </div>
            </article>
          ) : null}

          {voice.provider === 'windows-onecore' || voice.provider === 'windows-sapi' ? (
            <article className="card privacy-note">
              <Icon name="check" size={20} />
              <div>
                <h3>Voz local y privada</h3>
                <p>
                  El texto no sale de tu equipo. Para añadir más voces, abre Configuración de Windows → Hora e idioma → Voz e instala un paquete de texto a voz.
                </p>
              </div>
            </article>
          ) : null}
        </div>
      </section>
    </div>
  )
}
