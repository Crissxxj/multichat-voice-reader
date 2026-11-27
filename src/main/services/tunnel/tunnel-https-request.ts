import { lookup, Resolver, type LookupOneOptions } from 'node:dns'
import { request } from 'node:https'
import type { LookupFunction } from 'node:net'

const CLOUDFLARE_DNS_SERVERS = ['1.1.1.1', '1.0.0.1']

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string,
  family: number
) => void

type Resolve4 = (
  hostname: string,
  callback: (error: NodeJS.ErrnoException | null, addresses: string[]) => void
) => void

function resolveWithCloudflare(hostname: string, callback: Parameters<Resolve4>[1]): void {
  const resolver = new Resolver()
  resolver.setServers(CLOUDFLARE_DNS_SERVERS)
  resolver.resolve4(hostname, callback)
}

/**
 * Windows puede conservar un NXDOMAIN temporal aunque el subdominio del túnel
 * ya esté publicado. El fallback solo se usa para ese fallo y siempre conserva
 * el hostname para SNI y la validación normal del certificado HTTPS.
 */
export function createTunnelLookup(
  systemLookup: typeof lookup = lookup,
  resolve4: Resolve4 = resolveWithCloudflare
): LookupFunction {
  return ((
    hostname: string,
    options: LookupOneOptions,
    callback: LookupCallback
  ): void => {
    systemLookup(hostname, { ...options, all: false }, (error, address, family) => {
      if (!error) {
        callback(null, address, family)
        return
      }
      if (error.code !== 'ENOTFOUND' && error.code !== 'EAI_AGAIN') {
        callback(error, '', 0)
        return
      }

      resolve4(hostname, (fallbackError, addresses) => {
        const addressFallback = addresses?.[0]
        if (fallbackError || !addressFallback) {
          callback(error, '', 0)
          return
        }
        callback(null, addressFallback, 4)
      })
    })
  }) as LookupFunction
}

const tunnelLookup = createTunnelLookup()

export interface TunnelHttpsResponse {
  status: number
  webhookReady: boolean
}

interface TunnelHttpsRequestOptions {
  timeoutMs: number
  method?: 'GET' | 'POST'
  lookup?: LookupFunction
}

export async function requestTunnelHttps(
  value: string,
  options: TunnelHttpsRequestOptions
): Promise<TunnelHttpsResponse> {
  const url = new URL(value)
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.trycloudflare.com')) {
    throw new Error('La URL de comprobación del túnel no es válida.')
  }

  return new Promise<TunnelHttpsResponse>((resolve, reject) => {
    const outgoing = request(url, {
      method: options.method ?? 'GET',
      family: 4,
      lookup: options.lookup ?? tunnelLookup,
      signal: AbortSignal.timeout(options.timeoutMs),
      headers: {
        'Cache-Control': 'no-store',
        'User-Agent': 'MultiChat-Voice-Reader'
      }
    }, (response) => {
      const result = {
        status: response.statusCode ?? 0,
        webhookReady: response.headers['x-multichat-webhook'] === 'ready'
      }
      response.resume()
      resolve(result)
    })
    outgoing.once('error', reject)
    outgoing.end()
  })
}
