import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readFile, rename, writeFile, chmod } from 'node:fs/promises'
import path from 'node:path'
import { getMailPaths } from './config.js'
import { ERROR_CODES, MailError } from './protocol.js'

const execFileAsync = promisify(execFile)
const KEYCHAIN_SERVICE = 'com.winkoo.mail'
const ENCRYPTION_ALGO = 'aes-256-gcm'

async function atomicWriteFile(filePath, content, mode = 0o600) {
  await mkdir(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`
  await writeFile(tmpPath, content, { mode })
  await rename(tmpPath, filePath)
  try {
    await chmod(filePath, mode)
  } catch {
    // Windows may ignore POSIX mode bits
  }
}

async function commandExists(cmd, args = ['--version']) {
  try {
    await execFileAsync(cmd, args, { timeout: 2500 })
    return true
  } catch {
    return false
  }
}

let cachedBackend = null

/**
 * Detect the best available credential storage backend.
 * Order: explicit Winkoo credentials -> OS Keychain -> encrypted local vault file.
 */
export async function detectVaultBackend(options = {}) {
  if (options.credentialsService) return 'winkoo'
  if (options.forceBackend) return options.forceBackend
  if (process.env.WINKOO_MAIL_VAULT_BACKEND) return process.env.WINKOO_MAIL_VAULT_BACKEND
  if (cachedBackend && !options.refresh) return cachedBackend

  const platform = process.platform
  if (platform === 'darwin') {
    if (await commandExists('security', ['help'])) {
      // `security help` exits non-zero on some macOS builds, check stderr/existence instead
    }
    try {
      await execFileAsync('which', ['security'], { timeout: 2000 })
      cachedBackend = 'keychain'
      return cachedBackend
    } catch {
      // fallback
    }
  } else if (platform === 'linux') {
    try {
      await execFileAsync('which', ['secret-tool'], { timeout: 2000 })
      cachedBackend = 'keychain'
      return cachedBackend
    } catch {
      // fallback
    }
  } else if (platform === 'win32') {
    // PowerShell Credential Manager fallback supported via DPAPI / encrypted file
    cachedBackend = 'encrypted-file'
    return cachedBackend
  }

  cachedBackend = 'encrypted-file'
  return cachedBackend
}

async function keychainGet(ref) {
  if (process.platform === 'darwin') {
    try {
      const { stdout } = await execFileAsync('security', [
        'find-generic-password',
        '-s', KEYCHAIN_SERVICE,
        '-a', ref,
        '-w',
      ], { timeout: 5000 })
      return stdout.trim()
    } catch {
      return null
    }
  }
  if (process.platform === 'linux') {
    try {
      const { stdout } = await execFileAsync('secret-tool', [
        'lookup',
        'service', KEYCHAIN_SERVICE,
        'account', ref,
      ], { timeout: 5000 })
      return stdout.trim() || null
    } catch {
      return null
    }
  }
  return null
}

async function keychainSet(ref, value) {
  if (process.platform === 'darwin') {
    await execFileAsync('security', [
      'add-generic-password',
      '-U',
      '-s', KEYCHAIN_SERVICE,
      '-a', ref,
      '-w', value,
    ], { timeout: 5000 })
    return true
  }
  if (process.platform === 'linux') {
    return new Promise((resolve, reject) => {
      const child = execFile('secret-tool', [
        'store',
        '--label', `Winkoo Mail (${ref})`,
        'service', KEYCHAIN_SERVICE,
        'account', ref,
      ], (err) => {
        if (err) reject(err)
        else resolve(true)
      })
      child.stdin?.end(value)
    })
  }
  return false
}

async function keychainDelete(ref) {
  if (process.platform === 'darwin') {
    try {
      await execFileAsync('security', [
        'delete-generic-password',
        '-s', KEYCHAIN_SERVICE,
        '-a', ref,
      ], { timeout: 5000 })
      return true
    } catch {
      return false
    }
  }
  if (process.platform === 'linux') {
    try {
      await execFileAsync('secret-tool', [
        'clear',
        'service', KEYCHAIN_SERVICE,
        'account', ref,
      ], { timeout: 5000 })
      return true
    } catch {
      return false
    }
  }
  return false
}

export class EncryptedFileVault {
  constructor(paths = getMailPaths()) {
    this.paths = paths
  }

  async _getOrCreateKey() {
    try {
      const raw = await readFile(this.paths.vaultKeyFile)
      if (raw.length === 32) return raw
      if (raw.toString('utf8').trim().length === 64) {
        return Buffer.from(raw.toString('utf8').trim(), 'hex')
      }
    } catch (err) {
      if (err.code !== 'ENOENT') throw err
    }
    const key = crypto.randomBytes(32)
    await atomicWriteFile(this.paths.vaultKeyFile, key, 0o600)
    return key
  }

  async _loadAll() {
    let raw
    try {
      raw = await readFile(this.paths.vaultFile, 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') return {}
      throw err
    }
    const envelope = JSON.parse(raw)
    if (envelope.v !== 1 || !envelope.iv || !envelope.tag || !envelope.data) {
      throw new MailError(ERROR_CODES.VAULT_ERROR, 'Invalid encrypted vault envelope format.')
    }
    const key = await this._getOrCreateKey()
    const iv = Buffer.from(envelope.iv, 'base64')
    const tag = Buffer.from(envelope.tag, 'base64')
    const ciphertext = Buffer.from(envelope.data, 'base64')
    try {
      const decipher = crypto.createDecipheriv(ENCRYPTION_ALGO, key, iv)
      decipher.setAuthTag(tag)
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
      return JSON.parse(plaintext)
    } catch (cause) {
      throw new MailError(ERROR_CODES.VAULT_ERROR, 'Failed to decrypt vault (tampered data or mismatched key).', { cause })
    }
  }

  async _saveAll(map) {
    const key = await this._getOrCreateKey()
    const iv = crypto.randomBytes(12)
    const cipher = crypto.createCipheriv(ENCRYPTION_ALGO, key, iv)
    const plaintext = Buffer.from(JSON.stringify(map), 'utf8')
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
    const tag = cipher.getAuthTag()
    const envelope = {
      v: 1,
      alg: ENCRYPTION_ALGO,
      updatedAt: new Date().toISOString(),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
    }
    await atomicWriteFile(this.paths.vaultFile, JSON.stringify(envelope, null, 2), 0o600)
  }

  async get(ref) {
    const map = await this._loadAll()
    return map[ref] ?? null
  }

  async set(ref, value) {
    const map = await this._loadAll()
    map[ref] = value
    await this._saveAll(map)
  }

  async delete(ref) {
    const map = await this._loadAll()
    if (!(ref in map)) return false
    delete map[ref]
    await this._saveAll(map)
    return true
  }

  async listRefs() {
    const map = await this._loadAll()
    return Object.keys(map)
  }
}

/**
 * Tiered secret store: Winkoo credentials -> OS Keychain -> AES-256-GCM local vault.
 */
export class SecretVault {
  constructor(options = {}) {
    this.paths = options.paths || getMailPaths(options.home)
    this.credentialsService = options.credentialsService || null
    this.forceBackend = options.forceBackend || null
    this.fileVault = new EncryptedFileVault(this.paths)
  }

  async getBackend() {
    return detectVaultBackend({
      credentialsService: this.credentialsService,
      forceBackend: this.forceBackend,
    })
  }

  async getSecret(ref) {
    const raw = await this._getRaw(ref)
    if (raw === null || raw === undefined) return null
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw)
      } catch {
        return raw
      }
    }
    return raw
  }

  async setSecret(ref, secret) {
    const serialized = typeof secret === 'string' ? secret : JSON.stringify(secret)
    const backend = await this.getBackend()

    if (backend === 'winkoo' && this.credentialsService) {
      await this.credentialsService.set(ref, serialized)
      return { backend: 'winkoo', ref }
    }

    if (backend === 'keychain') {
      try {
        const ok = await keychainSet(ref, serialized)
        if (ok) return { backend: 'keychain', ref }
      } catch {
        // Automatic fallback to AES-256-GCM encrypted file vault
      }
    }

    await this.fileVault.set(ref, serialized)
    return { backend: 'encrypted-file', ref }
  }

  async deleteSecret(ref) {
    const backend = await this.getBackend()
    let deleted = false
    if (backend === 'winkoo' && this.credentialsService) {
      if (typeof this.credentialsService.unset === 'function') {
        await this.credentialsService.unset(ref)
        deleted = true
      } else if (typeof this.credentialsService.delete === 'function') {
        await this.credentialsService.delete(ref)
        deleted = true
      }
    }
    if (backend === 'keychain') {
      deleted = (await keychainDelete(ref)) || deleted
    }
    deleted = (await this.fileVault.delete(ref)) || deleted
    return deleted
  }

  async _getRaw(ref) {
    const backend = await this.getBackend()
    if (backend === 'winkoo' && this.credentialsService) {
      const val = await this.credentialsService.get(ref)
      if (val !== null && val !== undefined) return val
    }
    if (backend === 'keychain') {
      const val = await keychainGet(ref)
      if (val !== null) return val
    }
    return this.fileVault.get(ref)
  }
}
