import { useCallback, useEffect, useRef, useState } from 'react'
import type { AudioJob } from '@shared/types'
import { getErrorMessage, type Notify } from '@renderer/types'

type SinkCapableMediaElement = {
  setSinkId?: (sinkId: string) => Promise<void>
}

interface UseAudioPlayerOptions {
  volume: number
  outputDeviceId: string
  muted: boolean
  notify: Notify
}

interface AudioPlayerState {
  activeJobId: string | null
  lastError: string | null
  sinkError: string | null
  playJob: (job: AudioJob) => Promise<void>
  pausePlayback: () => void
  resumePlayback: () => void
  stopPlayback: () => void
  setPlaybackMuted: (muted: boolean) => void
}

export function useAudioPlayer({
  volume,
  outputDeviceId,
  muted,
  notify
}: UseAudioPlayerOptions): AudioPlayerState {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const activeJobRef = useRef<string | null>(null)
  const objectUrlRef = useRef<string | null>(null)
  const completedJobsRef = useRef(new Set<string>())
  const volumeRef = useRef(volume)
  const deviceRef = useRef(outputDeviceId)
  const mutedRef = useRef(muted)
  const notifyRef = useRef(notify)
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [lastError, setLastError] = useState<string | null>(null)
  const [sinkError, setSinkError] = useState<string | null>(null)

  useEffect(() => {
    volumeRef.current = volume
    if (audioRef.current) audioRef.current.volume = Math.min(1, Math.max(0, volume))
  }, [volume])

  useEffect(() => {
    mutedRef.current = muted
    if (audioRef.current) audioRef.current.muted = muted
  }, [muted])

  useEffect(() => {
    notifyRef.current = notify
  }, [notify])

  const finishJob = useCallback(async (jobId: string): Promise<void> => {
    if (completedJobsRef.current.has(jobId)) return
    completedJobsRef.current.add(jobId)
    if (activeJobRef.current === jobId) {
      activeJobRef.current = null
      setActiveJobId(null)
    }
    try {
      await window.multichat.completeAudio(jobId)
    } catch (error) {
      const message = `No se pudo confirmar la finalización del audio: ${getErrorMessage(error)}`
      setLastError(message)
      notifyRef.current('error', message)
    }
  }, [])

  const applySink = useCallback(async (deviceId: string): Promise<void> => {
    const audio = audioRef.current
    if (!audio || !deviceId) return
    const sinkCapable = audio as unknown as SinkCapableMediaElement
    if (typeof sinkCapable.setSinkId !== 'function') {
      const message = `El dispositivo «${deviceId}» no está disponible: setSinkId no es compatible.`
      setSinkError(message)
      notifyRef.current('error', message)
      return
    }
    try {
      await sinkCapable.setSinkId(deviceId)
      setSinkError(null)
    } catch (error) {
      const message = `No se pudo usar el dispositivo de salida: ${getErrorMessage(error)}`
      setSinkError(message)
      notifyRef.current('error', message)
    }
  }, [])

  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'auto'
    audioRef.current = audio

    const handleEnded = (): void => {
      const jobId = activeJobRef.current
      if (jobId) void finishJob(jobId)
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
        objectUrlRef.current = null
      }
    }

    const handleError = (): void => {
      const jobId = activeJobRef.current
      const details = audio.error?.message || 'El navegador no pudo decodificar el audio.'
      const message = `Error de reproducción: ${details}`
      setLastError(message)
      notifyRef.current('error', message)
      if (jobId) void finishJob(jobId)
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
        objectUrlRef.current = null
      }
    }

    audio.addEventListener('ended', handleEnded)
    audio.addEventListener('error', handleError)

    return () => {
      audio.removeEventListener('ended', handleEnded)
      audio.removeEventListener('error', handleError)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
      audioRef.current = null
    }
  }, [finishJob])

  useEffect(() => {
    deviceRef.current = outputDeviceId
    if (outputDeviceId && audioRef.current) void applySink(outputDeviceId)
  }, [applySink, outputDeviceId])

  const playJob = useCallback(
    async (job: AudioJob): Promise<void> => {
      const audio = audioRef.current
      if (!audio) return

      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
      const bytes = Uint8Array.from(job.audio)
      const mimeType = job.format === 'wav' ? 'audio/wav' : 'audio/mpeg'
      const blob = new Blob([bytes], { type: mimeType })
      const objectUrl = URL.createObjectURL(blob)
      objectUrlRef.current = objectUrl
      activeJobRef.current = job.jobId
      setActiveJobId(job.jobId)
      setLastError(null)
      audio.pause()
      audio.src = objectUrl
      audio.volume = Math.min(1, Math.max(0, volumeRef.current))
      audio.muted = mutedRef.current
      audio.load()

      if (deviceRef.current) await applySink(deviceRef.current)

      try {
        await audio.play()
      } catch (error) {
        const message = `No se pudo reproducir la voz: ${getErrorMessage(error)}`
        setLastError(message)
        notifyRef.current('error', message)
        await finishJob(job.jobId)
      }
    },
    [applySink, finishJob]
  )

  const pausePlayback = useCallback((): void => {
    audioRef.current?.pause()
  }, [])

  const resumePlayback = useCallback((): void => {
    const audio = audioRef.current
    if (!audio || !audio.src || !audio.paused) return
    void audio.play().catch((error: unknown) => {
      const message = `No se pudo reanudar la voz: ${getErrorMessage(error)}`
      setLastError(message)
      notifyRef.current('error', message)
    })
  }, [])

  const stopPlayback = useCallback((): void => {
    const audio = audioRef.current
    activeJobRef.current = null
    setActiveJobId(null)
    audio?.pause()
    if (audio) audio.currentTime = 0
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }, [])

  const setPlaybackMuted = useCallback((muted: boolean): void => {
    if (audioRef.current) audioRef.current.muted = muted
  }, [])

  return {
    activeJobId,
    lastError,
    sinkError,
    pausePlayback,
    playJob,
    resumePlayback,
    setPlaybackMuted,
    stopPlayback
  }
}
