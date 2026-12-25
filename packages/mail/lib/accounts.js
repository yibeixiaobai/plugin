import crypto from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getMailPaths } from './config.js'
import { detectPresetByEmail, getPresetById } from './presets.js'
import { SecretVault } from './vault.js'
import { ERROR_CODES, MailError } from './protocol.js'

function slugifyId(email) {
  const base = String(email || 'account')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  return base || `acct-${crypto.randomBytes(3).toString('hex')}`
}

async function atomicWriteJson(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`
  await writeFile(tmpPath, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 })
  await rename(tmpPath, filePath)
}

export class AccountManager {
  constructor(options = {}) {
    this.paths = options.paths || getMailPaths(options.home)
    this.vault = options.vault || new SecretVault({ paths: this.paths, credentialsService: options.credentialsService })
  }

  async _readStore() {
    try {
      const raw = await readFile(this.paths.accountsFile, 'utf8')
      const data = JSON.parse(raw)
      return {
        defaultAccountId: data.defaultAccountId || null,
        accounts: Array.isArray(data.accounts) ? data.accounts : [],
      }
    } catch (err) {
      if (err.code === 'ENOENT') return { defaultAccountId: null, accounts: [] }
      throw err
    }
  }

  async _writeStore(store) {
    await atomicWriteJson(this.paths.accountsFile, store)
  }

  async listAccounts() {
    const store = await this._readStore()
    return store.accounts.map(a => ({
      ...a,
      isDefault: a.id === store.defaultAccountId,
    }))
  }

  async getAccount(accountId) {
    const store = await this._readStore()
    if (!accountId) {
      const def = store.accounts.find(a => a.id === store.defaultAccountId) || store.accounts[0]
      if (!def) throw new MailError(ERROR_CODES.ACCOUNT_NOT_FOUND, 'No email accounts configured yet.')
      return { ...def, isDefault: def.id === store.defaultAccountId }
    }
    const found = store.accounts.find(a => a.id === accountId || a.email.toLowerCase() === String(accountId).toLowerCase())
    if (!found) throw new MailError(ERROR_CODES.ACCOUNT_NOT_FOUND, `Account not found: ${accountId}`)
    return { ...found, isDefault: found.id === store.defaultAccountId }
  }

  async addAccount(input, secret = null) {
    const email = String(input.email || '').trim().toLowerCase()
    if (!email || !email.includes('@')) {
      throw new MailError(ERROR_CODES.VALIDATION_ERROR, 'Valid email address is required.')
    }

    const preset = input.presetId ? getPresetById(input.presetId) : detectPresetByEmail(email)
    const adapter = input.adapter || preset.preferredAdapter
    const authMode = input.authMode || preset.authModes[0] || 'password'
    const store = await this._readStore()

    let id = input.id ? slugifyId(input.id) : slugifyId(email)
    if (store.accounts.some(a => a.id === id)) {
      id = `${id}-${crypto.randomBytes(2).toString('hex')}`
    }

    const secretRef = `winkoo-mail/account/${id}`
    const account = {
      id,
      email,
      displayName: String(input.displayName || email.split('@')[0]).trim(),
      presetId: preset.id,
      adapter,
      authMode,
      enabled: input.enabled !== false,
      cacheEnabled: input.cacheEnabled !== false,
      imap: input.imap ? { ...preset.imap, ...input.imap } : { ...preset.imap },
      smtp: input.smtp ? { ...preset.smtp, ...input.smtp } : { ...preset.smtp },
      secretRef,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    if (secret !== null && secret !== undefined) {
      const saved = await this.vault.setSecret(secretRef, secret)
      account.vaultBackend = saved.backend
    }

    store.accounts.push(account)
    if (!store.defaultAccountId || input.setDefault) {
      store.defaultAccountId = account.id
    }
    await this._writeStore(store)
    return { ...account, isDefault: account.id === store.defaultAccountId }
  }

  async updateAccount(accountId, patch = {}, secret = undefined) {
    const store = await this._readStore()
    const idx = store.accounts.findIndex(a => a.id === accountId)
    if (idx === -1) throw new MailError(ERROR_CODES.ACCOUNT_NOT_FOUND, `Account not found: ${accountId}`)

    const current = store.accounts[idx]
    const updated = {
      ...current,
      ...(patch.displayName !== undefined ? { displayName: String(patch.displayName).trim() } : {}),
      ...(patch.enabled !== undefined ? { enabled: Boolean(patch.enabled) } : {}),
      ...(patch.cacheEnabled !== undefined ? { cacheEnabled: Boolean(patch.cacheEnabled) } : {}),
      ...(patch.adapter !== undefined ? { adapter: patch.adapter } : {}),
      ...(patch.authMode !== undefined ? { authMode: patch.authMode } : {}),
      ...(patch.imap ? { imap: { ...current.imap, ...patch.imap } } : {}),
      ...(patch.smtp ? { smtp: { ...current.smtp, ...patch.smtp } } : {}),
      updatedAt: new Date().toISOString(),
    }

    if (secret !== undefined && secret !== null) {
      const saved = await this.vault.setSecret(current.secretRef, secret)
      updated.vaultBackend = saved.backend
    }

    store.accounts[idx] = updated
    if (patch.setDefault) store.defaultAccountId = updated.id
    await this._writeStore(store)
    return { ...updated, isDefault: updated.id === store.defaultAccountId }
  }

  async setDefaultAccount(accountId) {
    const store = await this._readStore()
    const found = store.accounts.find(a => a.id === accountId)
    if (!found) throw new MailError(ERROR_CODES.ACCOUNT_NOT_FOUND, `Account not found: ${accountId}`)
    store.defaultAccountId = found.id
    await this._writeStore(store)
    return { ...found, isDefault: true }
  }

  async removeAccount(accountId) {
    const store = await this._readStore()
    const idx = store.accounts.findIndex(a => a.id === accountId)
    if (idx === -1) return false
    const [removed] = store.accounts.splice(idx, 1)
    if (removed?.secretRef) {
      await this.vault.deleteSecret(removed.secretRef).catch(() => {})
    }
    if (store.defaultAccountId === accountId) {
      store.defaultAccountId = store.accounts[0]?.id || null
    }
    await this._writeStore(store)
    return true
  }

  async getSecret(account) {
    if (!account?.secretRef) return null
    return this.vault.getSecret(account.secretRef)
  }

  async setSecret(account, secret) {
    if (!account?.secretRef) throw new MailError(ERROR_CODES.VALIDATION_ERROR, 'Account has no secretRef.')
    return this.vault.setSecret(account.secretRef, secret)
  }
}
