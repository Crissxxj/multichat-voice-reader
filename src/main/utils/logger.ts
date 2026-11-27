type LogLevel = 'info' | 'warn' | 'error'

function write(level: LogLevel, scope: string, message: string, error?: unknown): void {
  const suffix = error instanceof Error ? `: ${error.message}` : ''
  console[level](`[${scope}] ${message}${suffix}`)
}

export const logger = {
  info: (scope: string, message: string): void => write('info', scope, message),
  warn: (scope: string, message: string, error?: unknown): void =>
    write('warn', scope, message, error),
  error: (scope: string, message: string, error?: unknown): void =>
    write('error', scope, message, error)
}
