import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { safeStorage } from 'electron'

interface EncryptedSecret {
  version: 1
  value: string
}

type SecretMap = Record<string, EncryptedSecret>

export class CredentialStore {
  private readonly filePath: string

  constructor(userDataPath: string) {
    this.filePath = join(userDataPath, 'credentials.enc.json')
  }

  async initialize(): Promise<void> {
    if (!await safeStorage.isAsyncEncryptionAvailable()) {
      throw new Error(
        'El almacén seguro de Windows no está disponible. No se guardarán credenciales en texto plano.'
      )
    }
    await mkdir(dirname(this.filePath), { recursive: true })
  }

  async set(name: string, secret: string): Promise<void> {
    await this.assertAvailable()
    if (!secret) {
      await this.delete(name)
      return
    }

    const encrypted = await safeStorage.encryptStringAsync(secret)
    const map = await this.readMap()
    map[name] = { version: 1, value: encrypted.toString('base64') }
    await this.writeMap(map)
  }

  async get(name: string): Promise<string | null> {
    await this.assertAvailable()
    const map = await this.readMap()
    const encrypted = map[name]
    if (!encrypted || encrypted.version !== 1) return null
    try {
      const decrypted = await safeStorage.decryptStringAsync(Buffer.from(encrypted.value, 'base64'))
      return decrypted.result
    } catch {
      return null
    }
  }

  async delete(name: string): Promise<void> {
    await this.assertAvailable()
    const map = await this.readMap()
    delete map[name]
    await this.writeMap(map)
  }

  private async assertAvailable(): Promise<void> {
    if (!await safeStorage.isAsyncEncryptionAvailable()) {
      throw new Error('El almacén seguro de Windows no está disponible.')
    }
  }

  private async readMap(): Promise<SecretMap> {
    try {
      const raw = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
      return parsed as SecretMap
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
      throw new Error('El archivo seguro de credenciales está dañado.')
    }
  }

  private async writeMap(map: SecretMap): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true })
    const temporaryPath = `${this.filePath}.tmp`
    await writeFile(temporaryPath, `${JSON.stringify(map, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600
    })
    await rename(temporaryPath, this.filePath)
  }
}
