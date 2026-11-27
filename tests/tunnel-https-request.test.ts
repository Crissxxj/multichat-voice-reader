import type { lookup, LookupOneOptions } from 'node:dns'
import type { LookupFunction } from 'node:net'
import { describe, expect, it, vi } from 'vitest'
import {
  createTunnelLookup,
  requestTunnelHttps
} from '../src/main/services/tunnel/tunnel-https-request'

type LookupResult = {
  error: NodeJS.ErrnoException | null
  address: unknown
  family: number | undefined
}

function runLookup(tunnelLookup: LookupFunction): Promise<LookupResult> {
  return new Promise((resolve) => {
    tunnelLookup('demo.trycloudflare.com', { all: false } as LookupOneOptions, (
      error,
      address,
      family
    ) => resolve({ error, address, family }))
  })
}

function dnsError(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`DNS ${code}`), { code })
}

describe('tunnel-https-request', () => {
  it('usa la resolución normal de Windows cuando funciona', async () => {
    const resolve4 = vi.fn()
    const systemLookup = vi.fn((_hostname, _options, callback) => {
      callback(null, '104.16.0.1', 4)
    })
    const tunnelLookup = createTunnelLookup(systemLookup as unknown as typeof lookup, resolve4)

    await expect(runLookup(tunnelLookup)).resolves.toMatchObject({
      error: null,
      address: '104.16.0.1',
      family: 4
    })
    expect(resolve4).not.toHaveBeenCalled()
  })

  it.each(['ENOTFOUND', 'EAI_AGAIN'])('recupera %s mediante Cloudflare DNS', async (code) => {
    const resolve4 = vi.fn((_hostname, callback) => callback(null, ['104.16.0.2']))
    const systemLookup = vi.fn((_hostname, _options, callback) => {
      callback(dnsError(code), '', 0)
    })
    const tunnelLookup = createTunnelLookup(systemLookup as unknown as typeof lookup, resolve4)

    await expect(runLookup(tunnelLookup)).resolves.toMatchObject({
      error: null,
      address: '104.16.0.2',
      family: 4
    })
    expect(resolve4).toHaveBeenCalledOnce()
  })

  it('conserva el error original si el DNS de respaldo tampoco resuelve', async () => {
    const resolve4 = vi.fn((_hostname, callback) => callback(dnsError('ENOTFOUND'), []))
    const systemLookup = vi.fn((_hostname, _options, callback) => {
      callback(dnsError('ENOTFOUND'), '', 0)
    })
    const tunnelLookup = createTunnelLookup(systemLookup as unknown as typeof lookup, resolve4)

    const result = await runLookup(tunnelLookup)
    expect(result.error?.code).toBe('ENOTFOUND')
    expect(result.address).toBe('')
  })

  it('no oculta otros errores de DNS mediante el respaldo', async () => {
    const resolve4 = vi.fn()
    const systemLookup = vi.fn((_hostname, _options, callback) => {
      callback(dnsError('EINVAL'), '', 0)
    })
    const tunnelLookup = createTunnelLookup(systemLookup as unknown as typeof lookup, resolve4)

    const result = await runLookup(tunnelLookup)
    expect(result.error?.code).toBe('EINVAL')
    expect(resolve4).not.toHaveBeenCalled()
  })

  it('rechaza destinos que no sean un Quick Tunnel HTTPS', async () => {
    await expect(requestTunnelHttps('https://example.com/webhook', { timeoutMs: 100 })).rejects.toThrow(
      'La URL de comprobación del túnel no es válida.'
    )
  })
})
