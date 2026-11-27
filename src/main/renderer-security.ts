function isLocalFileUrl(url: URL): boolean {
  return url.protocol === 'file:' && (!url.hostname || url.hostname === 'localhost')
}

function documentUrl(url: URL): string {
  const normalized = new URL(url)
  normalized.search = ''
  normalized.hash = ''
  return normalized.toString()
}

function getLocalDevelopmentOrigin(developmentRendererUrl?: string): string | null {
  if (!developmentRendererUrl) return null
  try {
    const development = new URL(developmentRendererUrl)
    return development.protocol === 'http:' && development.hostname === 'localhost'
      ? development.origin
      : null
  } catch {
    return null
  }
}

export function getDevelopmentRendererUrl(
  isPackaged: boolean,
  developmentRendererUrl?: string
): string | undefined {
  if (isPackaged || !getLocalDevelopmentOrigin(developmentRendererUrl)) return undefined
  return new URL(developmentRendererUrl as string).toString()
}

export function isTrustedRendererUrl(
  value: string,
  developmentRendererUrl?: string,
  rendererFileUrl?: string
): boolean {
  try {
    const url = new URL(value)
    if (isLocalFileUrl(url)) {
      if (!rendererFileUrl) return false
      return documentUrl(url) === documentUrl(new URL(rendererFileUrl))
    }
    const developmentOrigin = getLocalDevelopmentOrigin(developmentRendererUrl)
    return url.protocol === 'http:' && url.origin === developmentOrigin
  } catch {
    return false
  }
}

export function isAllowedRendererResourceUrl(
  value: string,
  developmentRendererUrl?: string
): boolean {
  try {
    const url = new URL(value)
    if (isLocalFileUrl(url)) return true
    if (url.protocol === 'devtools:' || url.protocol === 'blob:' || url.protocol === 'data:') {
      return true
    }

    const developmentOrigin = getLocalDevelopmentOrigin(developmentRendererUrl)
    if (url.protocol === 'http:') return url.origin === developmentOrigin
    return (
      url.protocol === 'ws:' &&
      developmentOrigin !== null &&
      url.origin === `ws:${developmentOrigin.slice('http:'.length)}`
    )
  } catch {
    return false
  }
}
