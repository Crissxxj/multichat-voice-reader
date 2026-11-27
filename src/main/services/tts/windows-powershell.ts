import { spawn } from 'node:child_process'

export interface PowerShellResult {
  stdout: string
  stderr: string
}

export function runWindowsPowerShell(
  script: string,
  options: {
    input?: string
    env?: NodeJS.ProcessEnv
    timeoutMs?: number
    errorMessage?: string
  } = {}
): Promise<PowerShellResult> {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      reject(new Error('Este proveedor de voz solo está disponible en Windows.'))
      return
    }

    const child = spawn(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
      {
        shell: false,
        windowsHide: true,
        env: { ...process.env, ...(options.env ?? {}) }
      }
    )

    let stdout = ''
    let stderr = ''
    let settled = false

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      reject(new Error('El proveedor de voz local excedió el tiempo de espera.'))
    }, options.timeoutMs ?? 45_000)

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk
    })
    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code !== 0) {
        const detail = stderr.trim().replace(/\s+/g, ' ').slice(0, 500)
        const fallback = options.errorMessage ?? 'Windows PowerShell no pudo generar el audio.'
        reject(new Error(detail ? `${fallback} ${detail}` : fallback))
        return
      }
      resolve({ stdout, stderr })
    })

    if (options.input !== undefined) child.stdin.end(options.input, 'utf8')
    else child.stdin.end()
  })
}
