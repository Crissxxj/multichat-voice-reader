import { describe, expect, it } from 'vitest'
import {
  getDevelopmentRendererUrl,
  isAllowedRendererResourceUrl,
  isTrustedRendererUrl
} from '../src/main/renderer-security'

const developmentUrl = 'http://localhost:5173'
const rendererFileUrl = 'file:///C:/app/resources/app/out/renderer/index.html'

describe('renderer-security', () => {
  it('acepta el archivo empaquetado esperado y el origen exacto de desarrollo', () => {
    expect(isTrustedRendererUrl(rendererFileUrl, undefined, rendererFileUrl)).toBe(true)
    expect(isTrustedRendererUrl(`${rendererFileUrl}?view=chat`, undefined, rendererFileUrl)).toBe(true)
    expect(isTrustedRendererUrl('http://localhost:5173/?view=chat', developmentUrl, rendererFileUrl)).toBe(true)
  })

  it('rechaza otros archivos, archivos remotos y localhost en producción', () => {
    expect(isTrustedRendererUrl('file:///C:/Users/user/AppData/Local/Temp/fake.html', undefined, rendererFileUrl)).toBe(false)
    expect(isTrustedRendererUrl('file://servidor.compartido/app/index.html', undefined, rendererFileUrl)).toBe(false)
    expect(isTrustedRendererUrl('http://localhost:5173/', undefined, rendererFileUrl)).toBe(false)
  })

  it('no confunde dominios o credenciales que empiezan por localhost', () => {
    expect(isTrustedRendererUrl('http://localhost:@example.com/', developmentUrl, rendererFileUrl)).toBe(false)
    expect(isTrustedRendererUrl('http://localhost.example.com/', developmentUrl, rendererFileUrl)).toBe(false)
    expect(isTrustedRendererUrl('http://localhost:5173.evil.example/', developmentUrl, rendererFileUrl)).toBe(false)
  })

  it('exige el mismo origen y rechaza protocolos o URL no válidas', () => {
    expect(isTrustedRendererUrl('http://localhost:9999/', developmentUrl, rendererFileUrl)).toBe(false)
    expect(isTrustedRendererUrl('https://localhost:5173/', developmentUrl, rendererFileUrl)).toBe(false)
    expect(isTrustedRendererUrl('javascript:alert(1)', developmentUrl, rendererFileUrl)).toBe(false)
    expect(isTrustedRendererUrl('no-es-una-url', developmentUrl, rendererFileUrl)).toBe(false)
  })

  it('ignora completamente la URL de desarrollo en una build empaquetada', () => {
    expect(getDevelopmentRendererUrl(true, developmentUrl)).toBeUndefined()
    expect(getDevelopmentRendererUrl(true, 'file:///C:/fake.html')).toBeUndefined()
    expect(getDevelopmentRendererUrl(false, developmentUrl)).toBe('http://localhost:5173/')
    expect(getDevelopmentRendererUrl(false, 'https://example.com/')).toBeUndefined()
    expect(getDevelopmentRendererUrl(false, 'no-es-una-url')).toBeUndefined()
  })

  it('limita los recursos de red al origen exacto de desarrollo', () => {
    expect(isAllowedRendererResourceUrl('http://localhost:5173/src/main.tsx', developmentUrl)).toBe(true)
    expect(isAllowedRendererResourceUrl('ws://localhost:5173/', developmentUrl)).toBe(true)
    expect(isAllowedRendererResourceUrl('http://localhost.example.com/', developmentUrl)).toBe(false)
    expect(isAllowedRendererResourceUrl('https://example.com/', developmentUrl)).toBe(false)
    expect(isAllowedRendererResourceUrl('file://servidor.compartido/app.js', developmentUrl)).toBe(false)
  })

  it('mantiene recursos locales necesarios y no habilita red en producción', () => {
    expect(isAllowedRendererResourceUrl('file:///C:/app/resources/app.asar/out/renderer/app.js')).toBe(true)
    expect(isAllowedRendererResourceUrl('blob:file:///00000000-0000-0000-0000-000000000000')).toBe(true)
    expect(isAllowedRendererResourceUrl('data:image/png;base64,AA==')).toBe(true)
    expect(isAllowedRendererResourceUrl('devtools://devtools/bundled/inspector.html')).toBe(true)
    expect(isAllowedRendererResourceUrl('http://localhost:5173/')).toBe(false)
  })
})
