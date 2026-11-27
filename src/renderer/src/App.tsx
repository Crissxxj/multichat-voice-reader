import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AppSettings,
  AppSnapshot,
  FilterSettings,
  OverlaySettings,
  PlatformStatus,
  ServerInfo,
  TtsState,
  TunnelStatus,
  VoiceSettings
} from '@shared/types'
import { Icon, type IconName } from '@renderer/components/Icon'
import { StatusBadge } from '@renderer/components/Controls'
import { useAudioPlayer } from '@renderer/hooks/useAudioPlayer'
import { DashboardPage, type TtsAction } from '@renderer/pages/DashboardPage'
import { FiltersPage } from '@renderer/pages/FiltersPage'
import { ObsPage } from '@renderer/pages/ObsPage'
import { PlatformsPage } from '@renderer/pages/PlatformsPage'
import { VoicePage } from '@renderer/pages/VoicePage'
import { SetupWizardPage } from '@renderer/pages/SetupWizardPage'
import { ChatPage } from '@renderer/pages/ChatPage'
import {
  getErrorMessage,
  type Notify,
  type SettingsPatch,
  type ToastKind
} from '@renderer/types'

type TabId = 'asistente' | 'principal' | 'chat' | 'plataformas' | 'voz' | 'filtros' | 'obs'

const chatWindowMode = new URLSearchParams(window.location.search).get('view') === 'chat'

interface ToastMessage {
  id: number
  kind: ToastKind
  message: string
}

interface NavItem {
  id: TabId
  label: string
  description: string
  icon: IconName
}

const navItems: NavItem[] = [
  {
    id: 'asistente',
    label: 'Configuración guiada',
    description: 'Voz, Kick y OBS paso a paso',
    icon: 'settings'
  },
  {
    id: 'principal',
    label: 'Principal',
    description: 'Estado y actividad',
    icon: 'dashboard'
  },
  {
    id: 'chat',
    label: 'Chat unificado',
    description: 'Mensajes en otra ventana',
    icon: 'chat'
  },
  {
    id: 'plataformas',
    label: 'Plataformas',
    description: 'Conectar fuentes',
    icon: 'platform'
  },
  {
    id: 'voz',
    label: 'Voz',
    description: 'Proveedor y salida',
    icon: 'voice'
  },
  {
    id: 'filtros',
    label: 'Filtros',
    description: 'Contenido y usuarios',
    icon: 'filter'
  },
  {
    id: 'obs',
    label: 'OBS',
    description: 'Overlay y streaming',
    icon: 'obs'
  }
]

function mergeSettings(base: AppSettings, patch: SettingsPatch): AppSettings {
  return {
    ...base,
    ...patch,
    voice: { ...base.voice, ...(patch.voice ?? {}) },
    filters: { ...base.filters, ...(patch.filters ?? {}) },
    overlay: { ...base.overlay, ...(patch.overlay ?? {}) },
    kick: { ...base.kick, ...(patch.kick ?? {}) },
    setup: { ...base.setup, ...(patch.setup ?? {}) }
  }
}

export function App(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [activeTab, setActiveTab] = useState<TabId>('principal')
  const [refreshing, setRefreshing] = useState(false)
  const [initialError, setInitialError] = useState<string | null>(null)
  const [busyTtsAction, setBusyTtsAction] = useState<TtsAction | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const snapshotRef = useRef<AppSnapshot | null>(null)
  const confirmedSettingsRef = useRef<AppSettings | null>(null)
  const optimisticSettingsRef = useRef<AppSettings | null>(null)
  const pendingSettingsRef = useRef(0)
  const settingsVersionRef = useRef(0)
  const settingsQueueRef = useRef<Promise<void>>(Promise.resolve())
  const toastIdRef = useRef(0)
  const initialTabSetRef = useRef(false)

  const notify = useCallback<Notify>((kind, message) => {
    toastIdRef.current += 1
    const id = toastIdRef.current
    setToasts((current) => [...current.slice(-3), { id, kind, message }])
  }, [])

  const commitSnapshot = useCallback((next: AppSnapshot): void => {
    snapshotRef.current = next
    setSnapshot(next)
  }, [])

  const refresh = useCallback(
    async (showNotification = false): Promise<void> => {
      setRefreshing(true)
      try {
        const next = await window.multichat.getSnapshot()
        if (!initialTabSetRef.current) {
          initialTabSetRef.current = true
          setActiveTab(next.settings.setup.completed ? 'principal' : 'asistente')
        }
        confirmedSettingsRef.current = next.settings
        if (pendingSettingsRef.current === 0) {
          optimisticSettingsRef.current = next.settings
          commitSnapshot(next)
        } else {
          commitSnapshot({
            ...next,
            settings: optimisticSettingsRef.current ?? next.settings
          })
        }
        setInitialError(null)
        if (showNotification) notify('success', 'Estado actualizado.')
      } catch (error) {
        const message = getErrorMessage(error)
        if (!snapshotRef.current) setInitialError(message)
        notify('error', `No se pudo actualizar la aplicación: ${message}`)
      } finally {
        setRefreshing(false)
      }
    },
    [commitSnapshot, notify]
  )

  useEffect(() => {
    void refresh(false)
  }, [refresh])

  const saveSettings = useCallback(
    async (patch: SettingsPatch): Promise<boolean> => {
      const current = snapshotRef.current
      if (!current) {
        notify('error', 'La aplicación todavía no está lista.')
        return false
      }

      const baseSettings = optimisticSettingsRef.current ?? current.settings
      const optimisticSettings = mergeSettings(baseSettings, patch)
      optimisticSettingsRef.current = optimisticSettings
      commitSnapshot({ ...current, settings: optimisticSettings })
      settingsVersionRef.current += 1
      const version = settingsVersionRef.current
      pendingSettingsRef.current += 1

      const operation = settingsQueueRef.current
        .catch(() => undefined)
        .then(() => window.multichat.updateSettings(patch))
      settingsQueueRef.current = operation.then(
        () => undefined,
        () => undefined
      )

      try {
        const result = await operation
        const next: AppSnapshot =
          'settings' in result
            ? result
            : { ...current, settings: result as unknown as AppSettings }
        confirmedSettingsRef.current = next.settings
        const latest = snapshotRef.current
        if (version === settingsVersionRef.current) {
          optimisticSettingsRef.current = next.settings
        }
        if (latest) {
          commitSnapshot({
            ...next,
            settings:
              version === settingsVersionRef.current
                ? next.settings
                : optimisticSettingsRef.current ?? latest.settings
          })
        }
        return true
      } catch (error) {
        notify('error', `No se pudieron guardar los ajustes: ${getErrorMessage(error)}`)
        const latest = snapshotRef.current
        const confirmed = confirmedSettingsRef.current
        if (latest && confirmed && version === settingsVersionRef.current) {
          optimisticSettingsRef.current = confirmed
          commitSnapshot({ ...latest, settings: confirmed })
        }
        return false
      } finally {
        pendingSettingsRef.current = Math.max(0, pendingSettingsRef.current - 1)
      }
    },
    [commitSnapshot, notify]
  )

  const saveVoice = useCallback(
    async (patch: Partial<VoiceSettings>): Promise<boolean> => {
      const current = snapshotRef.current
      if (!current) return false
      const base = optimisticSettingsRef.current ?? current.settings
      return saveSettings({ voice: { ...base.voice, ...patch } })
    },
    [saveSettings]
  )

  const saveFilters = useCallback(
    async (patch: Partial<FilterSettings>): Promise<boolean> => {
      const current = snapshotRef.current
      if (!current) return false
      const base = optimisticSettingsRef.current ?? current.settings
      return saveSettings({ filters: { ...base.filters, ...patch } })
    },
    [saveSettings]
  )

  const saveOverlay = useCallback(
    async (patch: Partial<OverlaySettings>): Promise<boolean> => {
      const current = snapshotRef.current
      if (!current) return false
      const base = optimisticSettingsRef.current ?? current.settings
      return saveSettings({ overlay: { ...base.overlay, ...patch } })
    },
    [saveSettings]
  )

  const audioPlayer = useAudioPlayer({
    volume: snapshot?.settings.voice.volume ?? 1,
    outputDeviceId: snapshot?.settings.voice.outputDeviceId ?? '',
    muted: snapshot?.ttsState.muted ?? false,
    notify
  })

  useEffect(() => {
    const unsubscribers: Array<() => void> = []
    try {
      unsubscribers.push(
        window.multichat.onMessage((message) => {
          const current = snapshotRef.current
          if (!current) return
          if (current.messages.some((item) => item.id === message.id)) return
          const messages = [...current.messages, message].slice(-200)
          commitSnapshot({ ...current, messages })
        })
      )
      unsubscribers.push(
        window.multichat.onPlatformStatus((status) => {
          const current = snapshotRef.current
          if (!current) return
          if (status.platform === 'kick') commitSnapshot({ ...current, kickStatus: status })
          if (status.platform === 'tiktok') commitSnapshot({ ...current, tiktokStatus: status })
        })
      )
      unsubscribers.push(
        window.multichat.onTtsState((ttsState) => {
          const current = snapshotRef.current
          if (!current) return
          commitSnapshot({ ...current, ttsState })
        })
      )
      if (!chatWindowMode) {
        unsubscribers.push(
          window.multichat.onTtsAudio((job) => {
            void audioPlayer.playJob(job)
          })
        )
      }
      unsubscribers.push(
        window.multichat.onTunnelStatus((tunnelStatus) => {
          const current = snapshotRef.current
          if (!current) return
          commitSnapshot({ ...current, tunnelStatus })
        })
      )
      unsubscribers.push(
        window.multichat.onSettingsChanged((settings) => {
          confirmedSettingsRef.current = settings
          const current = snapshotRef.current
          if (!current) return
          if (pendingSettingsRef.current === 0) {
            optimisticSettingsRef.current = settings
            commitSnapshot({ ...current, settings })
          } else {
            commitSnapshot({
              ...current,
              settings: optimisticSettingsRef.current ?? settings
            })
          }
        })
      )
    } catch (error) {
      notify('error', `No se pudieron activar las actualizaciones en vivo: ${getErrorMessage(error)}`)
    }
    return () => {
      for (const unsubscribe of unsubscribers) unsubscribe()
    }
  }, [audioPlayer.playJob, commitSnapshot, notify])

  const updateTtsState = useCallback(
    (ttsState: TtsState): void => {
      const current = snapshotRef.current
      if (!current) return
      commitSnapshot({ ...current, ttsState })
    },
    [commitSnapshot]
  )

  const updateKickStatus = useCallback(
    (kickStatus: PlatformStatus): void => {
      const current = snapshotRef.current
      if (!current) return
      commitSnapshot({ ...current, kickStatus })
    },
    [commitSnapshot]
  )

  const updateTiktokStatus = useCallback(
    (tiktokStatus: PlatformStatus): void => {
      const current = snapshotRef.current
      if (!current) return
      commitSnapshot({ ...current, tiktokStatus })
    },
    [commitSnapshot]
  )

  const runTtsAction = useCallback(
    async (action: TtsAction): Promise<void> => {
      const current = snapshotRef.current
      if (!current) return
      setBusyTtsAction(action)
      try {
        let state: TtsState
        switch (action) {
          case 'pause':
            state = await window.multichat.pauseTts()
            break
          case 'resume':
            state = await window.multichat.resumeTts()
            break
          case 'mute':
            state = await window.multichat.setMuted(!current.ttsState.muted)
            break
          case 'skip':
            state = await window.multichat.skipTts()
            break
          case 'clear':
            state = await window.multichat.clearTtsQueue()
            break
        }
        if (action === 'pause') audioPlayer.pausePlayback()
        if (action === 'resume') audioPlayer.resumePlayback()
        if (action === 'mute') audioPlayer.setPlaybackMuted(state.muted)
        if (action === 'skip' || action === 'clear') audioPlayer.stopPlayback()
        updateTtsState(state)
      } catch (error) {
        notify('error', `No se pudo completar la acción de voz: ${getErrorMessage(error)}`)
      } finally {
        setBusyTtsAction(null)
      }
    },
    [audioPlayer.pausePlayback, audioPlayer.resumePlayback, audioPlayer.setPlaybackMuted, audioPlayer.stopPlayback, notify, updateTtsState]
  )

  const connectKick = useCallback(
    async (request: {
      channelSlug: string
      clientId: string
      clientSecret: string
    }): Promise<boolean> => {
      const current = snapshotRef.current
      if (!current) return false
      const saved = await saveSettings({
        kick: {
          ...current.settings.kick,
          channelSlug: request.channelSlug,
          clientId: request.clientId
        }
      })
      if (!saved) return false
      try {
        const status = await window.multichat.kickConnect(request)
        updateKickStatus(status)
        notify('success', `Kick conectado correctamente a ${request.channelSlug}.`)
        return true
      } catch (error) {
        notify('error', `No se pudo conectar con Kick: ${getErrorMessage(error)}`)
        try {
          updateKickStatus(await window.multichat.kickStatus())
        } catch {
          // El error original ya informa al usuario.
        }
        return false
      }
    },
    [notify, saveSettings, updateKickStatus]
  )

  const disconnectKick = useCallback(async (): Promise<void> => {
    try {
      const status = await window.multichat.kickDisconnect()
      updateKickStatus(status)
      notify('success', 'Kick se ha desconectado.')
    } catch (error) {
      notify('error', `No se pudo desconectar Kick: ${getErrorMessage(error)}`)
    }
  }, [notify, updateKickStatus])

  const refreshKickStatus = useCallback(async (): Promise<void> => {
    try {
      const status = await window.multichat.kickStatus()
      updateKickStatus(status)
    } catch (error) {
      notify('error', `No se pudo consultar el estado de Kick: ${getErrorMessage(error)}`)
    }
  }, [notify, updateKickStatus])

  const connectTiktok = useCallback(async (): Promise<boolean> => {
    try {
      const status = await window.multichat.tiktokConnect()
      updateTiktokStatus(status)
      notify('success', 'Puente con TikFinity conectado. Comprueba que TikFinity siga conectado al LIVE.')
      return true
    } catch (error) {
      notify('error', `No se pudo conectar con TikFinity: ${getErrorMessage(error)}`)
      try {
        updateTiktokStatus(await window.multichat.tiktokStatus())
      } catch {
        // El error original ya informa al usuario.
      }
      return false
    }
  }, [notify, updateTiktokStatus])

  const disconnectTiktok = useCallback(async (): Promise<void> => {
    try {
      const status = await window.multichat.tiktokDisconnect()
      updateTiktokStatus(status)
      notify('success', 'TikFinity se ha desconectado y no habrá más reintentos.')
    } catch (error) {
      notify('error', `No se pudo desconectar TikFinity: ${getErrorMessage(error)}`)
    }
  }, [notify, updateTiktokStatus])

  const refreshTiktokStatus = useCallback(async (): Promise<void> => {
    try {
      updateTiktokStatus(await window.multichat.tiktokStatus())
    } catch (error) {
      notify('error', `No se pudo consultar el estado de TikFinity: ${getErrorMessage(error)}`)
    }
  }, [notify, updateTiktokStatus])

  const updateTunnelStatus = useCallback(
    (tunnelStatus: TunnelStatus): void => {
      const current = snapshotRef.current
      if (!current) return
      commitSnapshot({ ...current, tunnelStatus })
    },
    [commitSnapshot]
  )

  const completeSetup = useCallback(async (): Promise<void> => {
    const saved = await saveSettings({ setup: { completed: true } })
    if (!saved) return
    setActiveTab('principal')
    notify('success', 'Configuración guardada. Ya puedes usar MultiChat.')
  }, [notify, saveSettings])

  const updateServerInfo = useCallback(
    (serverInfo: ServerInfo): void => {
      const current = snapshotRef.current
      if (!current) return
      commitSnapshot({ ...current, serverInfo })
    },
    [commitSnapshot]
  )

  useEffect(() => {
    if (toasts.length === 0) return
    const timer = window.setTimeout(() => {
      setToasts((current) => current.slice(1))
    }, 4800)
    return () => window.clearTimeout(timer)
  }, [toasts])

  if (!snapshot) {
    return (
      <div className="boot-screen">
        <div className="boot-brand">
          <span className="brand-mark large">
            <span />
            <span />
            <span />
            <span />
          </span>
          <div>
            <strong>MultiChat</strong>
            <span>Voice Reader</span>
          </div>
        </div>
        {initialError ? (
          <div className="boot-error">
            <Icon name="alert" size={22} />
            <div>
              <strong>No se pudo iniciar MultiChat</strong>
              <p>{initialError}</p>
            </div>
            <button className="button button-primary" onClick={() => void refresh(false)} type="button">
              <Icon name="refresh" size={17} />
              Reintentar
            </button>
          </div>
        ) : (
          <div className="boot-loader">
            <span />
            <p>Preparando el centro de control…</p>
          </div>
        )}
      </div>
    )
  }

  if (chatWindowMode) {
    return <ChatPage messages={snapshot.messages} standalone />
  }

  const currentNav = navItems.find((item) => item.id === activeTab) ?? navItems[0]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <div className="brand-copy">
            <strong>MultiChat</strong>
            <span>Voice Reader</span>
          </div>
        </div>

        <nav className="main-nav" aria-label="Navegación principal">
          <span className="nav-label">Espacio de trabajo</span>
          {navItems.map((item) => (
            <button
              aria-current={activeTab === item.id ? 'page' : undefined}
              className={`nav-item${activeTab === item.id ? ' is-active' : ''}`}
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              type="button"
            >
              <span className="nav-icon">
                <Icon name={item.icon} size={20} />
              </span>
              <span className="nav-copy">
                <strong>{item.label}</strong>
                <small>{item.description}</small>
              </span>
              {item.id === 'principal' && snapshot.ttsState.pendingCount > 0 ? (
                <span className="nav-count">{snapshot.ttsState.pendingCount}</span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-status">
            <span className={`connection-light ${snapshot.kickStatus.state}`} />
            <div>
              <span>Kick</span>
              <strong>{snapshot.kickStatus.detail}</strong>
            </div>
          </div>
          <div className="sidebar-status">
            <span className={`connection-light ${snapshot.serverInfo ? 'connected' : 'disconnected'}`} />
            <div>
              <span>Servidor</span>
              <strong>{snapshot.serverInfo ? `Puerto ${snapshot.serverInfo.port}` : 'No disponible'}</strong>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-mark small" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </span>
            <strong>MultiChat</strong>
          </div>
          <div className="topbar-title">
            <span>{currentNav?.description}</span>
            <strong>{currentNav?.label}</strong>
          </div>
          <div className="topbar-actions">
            <StatusBadge state={snapshot.kickStatus.state} />
            <button
              aria-label="Actualizar estado general"
              className="icon-button"
              disabled={refreshing}
              onClick={() => void refresh(true)}
              title="Actualizar"
              type="button"
            >
              <Icon className={refreshing ? 'spin' : undefined} name="refresh" size={19} />
            </button>
          </div>
        </header>

        <div className="content-area">
          {activeTab === 'asistente' ? (
            <SetupWizardPage
              kickStatus={snapshot.kickStatus}
              notify={notify}
              onComplete={completeSetup}
              onConnect={connectKick}
              onOpenAdvanced={setActiveTab}
              onSaveVoice={saveVoice}
              onTunnelChange={updateTunnelStatus}
              serverInfo={snapshot.serverInfo}
              settings={snapshot.settings}
              tunnelStatus={snapshot.tunnelStatus}
            />
          ) : null}
          {activeTab === 'principal' ? (
            <DashboardPage
              busyAction={busyTtsAction}
              onRefresh={() => refresh(true)}
              onTtsAction={runTtsAction}
              refreshing={refreshing}
              snapshot={snapshot}
            />
          ) : null}
          {activeTab === 'chat' ? (
            <ChatPage messages={snapshot.messages} notify={notify} />
          ) : null}
          {activeTab === 'plataformas' ? (
            <PlatformsPage
              kickSettings={snapshot.settings.kick}
              kickStatus={snapshot.kickStatus}
              tiktokStatus={snapshot.tiktokStatus}
              notify={notify}
              onConnect={connectKick}
              onTiktokConnect={connectTiktok}
              onTiktokDisconnect={disconnectTiktok}
              onTiktokRefreshStatus={refreshTiktokStatus}
              onTunnelChange={updateTunnelStatus}
              tunnelStatus={snapshot.tunnelStatus}
              onDisconnect={disconnectKick}
              onRefreshStatus={refreshKickStatus}
            />
          ) : null}
          {activeTab === 'voz' ? (
            <VoicePage
              notify={notify}
              onSave={saveVoice}
              playbackError={audioPlayer.lastError}
              sinkError={audioPlayer.sinkError}
              voice={snapshot.settings.voice}
            />
          ) : null}
          {activeTab === 'filtros' ? (
            <FiltersPage filters={snapshot.settings.filters} onSave={saveFilters} />
          ) : null}
          {activeTab === 'obs' ? (
            <ObsPage
              notify={notify}
              onSave={saveOverlay}
              onServerInfoChange={updateServerInfo}
              overlay={snapshot.settings.overlay}
              serverInfo={snapshot.serverInfo}
            />
          ) : null}
        </div>
      </main>

      <div className="toast-viewport" aria-live="polite" aria-atomic="true">
        {toasts.map((toast) => (
          <div className={`toast toast-${toast.kind}`} key={toast.id} role="status">
            <span className="toast-icon">
              <Icon name={toast.kind === 'success' ? 'check' : toast.kind === 'error' ? 'alert' : 'voice'} size={18} />
            </span>
            <p>{toast.message}</p>
            <button
              aria-label="Cerrar notificación"
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
              type="button"
            >
              <Icon name="close" size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
