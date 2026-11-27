import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import { AppSettingsSchema, type SettingsPatch } from '@shared/schemas'
import type { AppSettings } from '@shared/types'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function mergeSettings(base: AppSettings, patch: SettingsPatch): AppSettings {
  const merged = {
    ...base,
    ...patch,
    voice: { ...base.voice, ...(patch.voice ?? {}) },
    filters: { ...base.filters, ...(patch.filters ?? {}) },
    overlay: { ...base.overlay, ...(patch.overlay ?? {}) },
    kick: { ...base.kick, ...(patch.kick ?? {}) },
    setup: { ...base.setup, ...(patch.setup ?? {}) }
  }

  return AppSettingsSchema.parse(merged)
}

export class AppStore {
  private readonly settingsPath: string
  private settings: AppSettings = structuredClone(DEFAULT_SETTINGS)

  constructor(userDataPath: string) {
    this.settingsPath = join(userDataPath, 'settings.json')
  }

  async initialize(): Promise<void> {
    try {
      const raw = await readFile(this.settingsPath, 'utf8')
      const parsed = JSON.parse(raw) as unknown
      this.settings = AppSettingsSchema.parse(parsed)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        // Un archivo corrupto no debe impedir abrir la aplicación.
        const backupPath = `${this.settingsPath}.corrupt-${Date.now()}`
        try {
          await rename(this.settingsPath, backupPath)
        } catch {
          // Si tampoco se puede renombrar, se conservará el archivo para diagnóstico manual.
        }
      }
      await this.persist(structuredClone(DEFAULT_SETTINGS))
    }
  }

  getSettings(): AppSettings {
    return structuredClone(this.settings)
  }

  async updateSettings(patch: SettingsPatch): Promise<AppSettings> {
    this.settings = mergeSettings(this.settings, patch)
    await this.persist(this.settings)
    return this.getSettings()
  }

  private async persist(settings: AppSettings): Promise<void> {
    await mkdir(dirname(this.settingsPath), { recursive: true })
    const temporaryPath = `${this.settingsPath}.tmp`
    await writeFile(temporaryPath, `${JSON.stringify(settings, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600
    })
    await rename(temporaryPath, this.settingsPath)
  }
}
