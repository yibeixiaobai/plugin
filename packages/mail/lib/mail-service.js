import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { AccountManager } from './accounts.js'
import { AuditLogger } from './audit.js'
import { getMailPaths } from './config.js'
import { MetadataIndexStore } from './index-store.js'
import { PermissionStore } from './permissions.js'
import { ERROR_CODES, MailError, normalizeError } from './protocol.js'
import {
  resolveSafeDownloadPath,
  sanitizeEmailBody,
  wrapUntrustedEmail,
} from './sanitize.js'
import { GmailAdapter } from './adapters/gmail.js'
import { GraphAdapter } from './adapters/graph.js'
import { ImapSmtpAdapter } from './adapters/imap-smtp.js'

export class MailService {
  constructor(options = {}) {
    this.paths = options.paths || getMailPaths(options.home)
    this.accounts = options.accounts || new AccountManager({ paths: this.paths, credentialsService: options.credentialsService })
    this.permissions = options.permissions || new PermissionStore({ paths: this.paths })
    this.audit = options.audit || new AuditLogger({ paths: this.paths })
    this.index = options.index || new MetadataIndexStore({ paths: this.paths })
    this.adapterFactory = options.adapterFactory || null
  }

  _buildAdapter(account) {
    if (this.adapterFactory) return this.adapterFactory(account)
    const opts = {
      account,
      getSecret: () => this.accounts.getSecret(account),
      updateSecret: (secret) => this.accounts.setSecret(account, secret),
    }
    if (account.adapter === 'gmail') return new GmailAdapter(opts)
    if (account.adapter === 'graph') return new GraphAdapter(opts)
    return new ImapSmtpAdapter(opts)
  }

  async _authorize({ accountId, capability, tool, args = {}, actor = 'mcp', enforceConfirm = false }) {
    const account = await this.accounts.getAccount(accountId)
    if (!account.enabled) {
      await this.audit.log({
        actor,
        accountId: account.id,
        tool,
        capability,
        decision: 'deny',
        ruleHit: 'account.enabled',
        errorCode: ERROR_CODES.PERMISSION_DENIED,
      })
      throw new MailError(ERROR_CODES.PERMISSION_DENIED, `Account "${account.id}" is disabled.`)
    }

    const verdict = await this.permissions.check({
      accountId: account.id,
      capability,
      tool,
      args,
      actor,
      enforceConfirm,
    })

    if (!verdict.allowed) {
      await this.audit.log({
        actor,
        accountId: account.id,
        tool,
        capability,
        decision: verdict.requiresConfirm ? 'confirm_required' : 'deny',
        ruleHit: verdict.ruleHit,
        subjectPreview: args.subject,
        errorCode: verdict.code,
      })
      throw new MailError(verdict.code, verdict.reason, {
        details: {
          ruleHit: verdict.ruleHit,
          ...(verdict.preview ? { preview: verdict.preview } : {}),
        },
      })
    }

    return { account, verdict }
  }

  async _runWithGuard({ accountId, capability, tool, args = {}, actor = 'mcp' }, fn) {
    const { account, verdict } = await this._authorize({ accountId, capability, tool, args, actor })
    try {
      const adapter = this._buildAdapter(account)
      const result = await fn({ account, adapter, verdict })
      await this.audit.log({
        actor,
        accountId: account.id,
        tool,
        capability,
        decision: 'allow',
        outcome: 'ok',
        subjectPreview: args.subject,
        targetCount: Array.isArray(args.messageIds) ? args.messageIds.length : undefined,
      })
      return result
    } catch (rawErr) {
      const err = normalizeError(rawErr)
      await this.audit.log({
        actor,
        accountId: account.id,
        tool,
        capability,
        decision: 'allow',
        outcome: 'error',
        errorCode: err.code,
      })
      throw err
    }
  }

  _formatMessageForActor(msg, { accountId, actor, redact, wrapUntrusted }) {
    const isHtml = !msg.text && Boolean(msg.html)
    const bodyText = sanitizeEmailBody(msg.text || msg.html || '', { isHtml, redact })
    const wrapped = wrapUntrusted && actor === 'mcp'
      ? wrapUntrustedEmail(bodyText, { accountId, messageId: msg.id, from: msg.from })
      : bodyText
    return {
      ...msg,
      text: wrapped,
      ...(wrapUntrusted && actor === 'mcp' ? { html: undefined } : {}),
    }
  }

  async listAccountsSummary() {
    const [accounts, policy] = await Promise.all([
      this.accounts.listAccounts(),
      this.permissions.load(),
    ])
    return {
      emergencyReadOnly: Boolean(policy.global?.emergencyReadOnly),
      accounts: accounts.map((a) => {
        const acctPolicy = policy.accounts?.[a.id]
        return {
          id: a.id,
          email: a.email,
          displayName: a.displayName,
          presetId: a.presetId,
          adapter: a.adapter,
          authMode: a.authMode,
          enabled: a.enabled,
          cacheEnabled: a.cacheEnabled,
          isDefault: a.isDefault,
          vaultBackend: a.vaultBackend || null,
          permissionPreset: acctPolicy?.preset || 'draft',
        }
      }),
    }
  }

  async testConnection(accountId) {
    const account = await this.accounts.getAccount(accountId)
    const adapter = this._buildAdapter(account)
    return adapter.testConnection()
  }

  async listFolders(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'search', tool: 'mail_list_folders', args, actor }, async ({ adapter }) => {
      return adapter.listFolders()
    })
  }

  async listMessages(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'search', tool: 'mail_list_messages', args, actor }, async ({ account, adapter, verdict }) => {
      const res = await adapter.listMessages({ folder: args.folder || 'INBOX', limit: args.limit || 20, query: args.query || '' })
      if (verdict.globalPolicy.localCacheEnabled && account.cacheEnabled && res.items?.length) {
        await this.index.upsertMessages(account.id, args.folder || 'INBOX', res.items).catch(() => {})
      }
      const items = (res.items || []).map(m => ({
        ...m,
        accountId: account.id,
        snippet: actor === 'mcp' ? wrapUntrustedEmail(sanitizeEmailBody(m.snippet || '', { redact: verdict.accountPolicy.redactSecrets, maxLength: 500 }), { accountId: account.id, messageId: m.id, from: m.from }) : m.snippet,
      }))
      return { accountId: account.id, items, nextPageToken: res.nextPageToken || null }
    })
  }

  async searchMessages(args = {}, actor = 'mcp') {
    if (!args.accountId) {
      // Unified search across cached index when no account specified
      const cached = await this.index.query({ query: args.query || '', limit: args.limit || 30 })
      return {
        source: 'local-index',
        items: cached.map(m => ({
          ...m,
          snippet: actor === 'mcp' ? wrapUntrustedEmail(m.snippet || '', { accountId: m.accountId, messageId: m.id, from: m.from }) : m.snippet,
        })),
      }
    }
    return this._runWithGuard({ accountId: args.accountId, capability: 'search', tool: 'mail_search_messages', args, actor }, async ({ account, adapter, verdict }) => {
      const res = await adapter.searchMessages({ folder: args.folder || 'INBOX', query: args.query || '', limit: args.limit || 20 })
      if (verdict.globalPolicy.localCacheEnabled && account.cacheEnabled && res.items?.length) {
        await this.index.upsertMessages(account.id, args.folder || 'INBOX', res.items).catch(() => {})
      }
      return { accountId: account.id, items: res.items || [] }
    })
  }

  async getMessage(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'read', tool: 'mail_get_message', args, actor }, async ({ account, adapter, verdict }) => {
      const msg = await adapter.getMessage({ folder: args.folder || 'INBOX', messageId: args.messageId })
      return this._formatMessageForActor(msg, {
        accountId: account.id,
        actor,
        redact: Boolean(verdict.accountPolicy.redactSecrets ?? verdict.globalPolicy.redactSecretsByDefault),
        wrapUntrusted: verdict.globalPolicy.promptInjectionDefense !== 'off',
      })
    })
  }

  async getThread(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'read', tool: 'mail_get_thread', args, actor }, async ({ account, adapter, verdict }) => {
      const thread = await adapter.getThread({ threadId: args.threadId })
      const redact = Boolean(verdict.accountPolicy.redactSecrets ?? verdict.globalPolicy.redactSecretsByDefault)
      return {
        ...thread,
        messages: (thread.messages || []).map(m => this._formatMessageForActor(m, {
          accountId: account.id,
          actor,
          redact,
          wrapUntrusted: verdict.globalPolicy.promptInjectionDefense !== 'off',
        })),
      }
    })
  }

  async getAttachmentInfo(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'readAttachments', tool: 'mail_get_attachment_info', args, actor }, async ({ adapter }) => {
      const msg = await adapter.getMessage({ folder: args.folder || 'INBOX', messageId: args.messageId })
      return { messageId: msg.id, attachments: msg.attachments || [] }
    })
  }

  async downloadAttachment(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'downloadAttachments', tool: 'mail_download_attachment', args, actor }, async ({ account, adapter, verdict }) => {
      const targetDir = args.targetDir ? path.resolve(args.targetDir) : path.join(this.paths.downloadsDir, account.id)
      await mkdir(targetDir, { recursive: true })
      const targetPath = resolveSafeDownloadPath(targetDir, args.filename || 'attachment', verdict.globalPolicy.blockedAttachmentExtensions)
      const buf = await adapter.getAttachment({ folder: args.folder || 'INBOX', messageId: args.messageId, attachmentId: args.attachmentId })
      const maxBytes = verdict.globalPolicy.maxAttachmentSizeMB * 1024 * 1024
      if (buf.length > maxBytes) {
        throw new MailError(ERROR_CODES.ATTACHMENT_BLOCKED, `Attachment exceeds global limit (${verdict.globalPolicy.maxAttachmentSizeMB} MB).`)
      }
      await writeFile(targetPath, buf, { mode: 0o600 })
      return { ok: true, path: targetPath, bytes: buf.length }
    })
  }

  async listDrafts(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'draft', tool: 'mail_list_drafts', args, actor }, ({ adapter }) => adapter.listDrafts({ limit: args.limit || 20 }))
  }

  async createDraft(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'draft', tool: 'mail_create_draft', args, actor }, ({ adapter }) => adapter.createDraft(args))
  }

  async updateDraft(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'draft', tool: 'mail_update_draft', args, actor }, ({ adapter }) => adapter.updateDraft(args))
  }

  async deleteDraft(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'draft', tool: 'mail_delete_draft', args, actor }, ({ adapter }) => adapter.deleteDraft(args))
  }

  async sendMessage(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'send', tool: 'mail_send_message', args, actor }, ({ adapter }) => adapter.sendMessage(args))
  }

  async replyMessage(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'reply', tool: 'mail_reply_message', args, actor }, ({ adapter }) => adapter.replyMessage(args))
  }

  async forwardMessage(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'forward', tool: 'mail_forward_message', args, actor }, ({ adapter }) => adapter.forwardMessage(args))
  }

  async setFlags(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'markFlags', tool: 'mail_set_flags', args, actor }, ({ adapter }) => adapter.setFlags(args))
  }

  async moveMessages(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'move', tool: 'mail_move_messages', args, actor }, ({ adapter }) => adapter.moveMessages(args))
  }

  async archiveMessages(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'archive', tool: 'mail_archive_messages', args, actor }, ({ adapter }) => adapter.archiveMessages(args))
  }

  async trashMessages(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'trash', tool: 'mail_trash_messages', args, actor }, ({ adapter }) => adapter.trashMessages(args))
  }

  async deleteMessages(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'permanentDelete', tool: 'mail_delete_messages', args, actor }, ({ adapter }) => adapter.deleteMessages(args))
  }

  async manageFolder(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'manageFolders', tool: 'mail_manage_folder', args, actor }, ({ adapter }) => {
      if (args.action === 'create') return adapter.createFolder({ name: args.name })
      if (args.action === 'rename') return adapter.renameFolder({ folderId: args.folderId, name: args.name })
      if (args.action === 'delete') return adapter.deleteFolder({ folderId: args.folderId })
      throw new MailError(ERROR_CODES.VALIDATION_ERROR, `Unknown folder action: ${args.action}`)
    })
  }

  async manageRule(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'manageRules', tool: 'mail_manage_rule', args, actor }, ({ adapter }) => {
      if (args.action === 'list') return adapter.listRules()
      if (args.action === 'create') return adapter.createRule({ criteria: args.criteria, action: args.ruleAction })
      if (args.action === 'delete') return adapter.deleteRule({ ruleId: args.ruleId })
      throw new MailError(ERROR_CODES.VALIDATION_ERROR, `Unknown rule action: ${args.action}`)
    })
  }

  async unsubscribe(args = {}, actor = 'mcp') {
    return this._runWithGuard({ accountId: args.accountId, capability: 'unsubscribe', tool: 'mail_unsubscribe', args, actor }, async ({ adapter }) => {
      const msg = await adapter.getMessage({ folder: args.folder || 'INBOX', messageId: args.messageId })
      const raw = msg.listUnsubscribe || ''
      if (!raw) return { ok: false, reason: 'No List-Unsubscribe header present in this email.' }
      return { ok: true, listUnsubscribe: raw, note: 'Extracted List-Unsubscribe header; review target before opening or sending.' }
    })
  }

  async listTemplates() {
    try {
      const raw = await readFile(this.paths.templatesFile, 'utf8')
      const data = JSON.parse(raw)
      return Array.isArray(data) ? data : []
    } catch (err) {
      if (err.code === 'ENOENT') return []
      throw err
    }
  }

  async saveTemplate({ id, name, subject = '', body = '' }) {
    const list = await this.listTemplates()
    const tplId = id || crypto.randomBytes(4).toString('hex')
    const item = { id: tplId, name: String(name || 'Untitled').trim(), subject, body, updatedAt: new Date().toISOString() }
    const idx = list.findIndex(t => t.id === tplId)
    if (idx === -1) list.push(item)
    else list[idx] = item
    await mkdir(path.dirname(this.paths.templatesFile), { recursive: true })
    const tmp = `${this.paths.templatesFile}.${crypto.randomBytes(4).toString('hex')}.tmp`
    await writeFile(tmp, JSON.stringify(list, null, 2) + '\n', { mode: 0o600 })
    await rename(tmp, this.paths.templatesFile)
    return item
  }

  async deleteTemplate(id) {
    const list = await this.listTemplates()
    const next = list.filter(t => t.id !== id)
    if (next.length === list.length) return false
    await mkdir(path.dirname(this.paths.templatesFile), { recursive: true })
    await writeFile(this.paths.templatesFile, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 })
    return true
  }
}
