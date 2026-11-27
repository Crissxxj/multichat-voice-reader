import type { MultiChatApi } from '@shared/api'

export type { SettingsPatch } from '@shared/schemas'

declare global {
  interface Window {
    multichat: MultiChatApi
  }
}

export type ToastKind = 'success' | 'error' | 'info'

export type Notify = (kind: ToastKind, message: string) => void

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return 'Se produjo un error inesperado.'
}
