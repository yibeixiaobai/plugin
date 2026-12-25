import { ImapFlow } from 'imapflow'
import nodemailer from 'nodemailer'
import { simpleParser } from 'mailparser'
import { BaseMailAdapter, buildRfc2822 } from './base.js'
import { ERROR_CODES, MailError } from '../protocol.js'

function formatAddr(addrObj) {
  if (!addrObj) return ''
  if (typeof addrObj === 'string') return addrObj
  if (addrObj.text) return addrObj.text
  if (Array.isArray(addrObj)) return addrObj.map(a => a.address || a.name).filter(Boolean).join(', ')
  return ''
}

export class ImapSmtpAdapter extends BaseMailAdapter {
  constructor(opts) {
    super(opts)
    this.imapFactory = opts.imapFactory || (cfg => new ImapFlow(cfg))
    this.smtpFactory = opts.smtpFactory || (cfg => nodemailer.createTransport(cfg))
  }

  async _resolveAuth() {
    const secret = await this.getSecret()
    if (!secret) throw new MailError(ERROR_CODES.AUTH_FAILED, `No credentials stored for account "${this.account.id}".`)
    if (typeof secret === 'object' && secret.accessToken) {
      return { user: this.account.email, accessToken: secret.accessToken }
    }
    const pass = typeof secret === 'string' ? secret : (secret.password || secret.pass || '')
    return { user: this.account.email, pass }
  }

  async _withImap(fn) {
    const auth = await this._resolveAuth()
    const imapCfg = this.account.imap || {}
    const client = this.imapFactory({
      host: imapCfg.host,
      port: Number(imapCfg.port || 993),
      secure: imapCfg.secure !== false,
      auth,
      logger: false,
      tls: imapCfg.allowSelfSigned ? { rejectUnauthorized: false } : undefined,
    })
    await client.connect()
    try {
      return await fn(client)
    } finally {
      await client.logout().catch(() => client.close())
    }
  }

  async _createTransporter() {
    const auth = await this._resolveAuth()
    const smtpCfg = this.account.smtp || {}
    const authBlock = auth.accessToken
      ? { type: 'OAuth2', user: auth.user, accessToken: auth.accessToken }
      : { user: auth.user, pass: auth.pass }
    return this.smtpFactory({
      host: smtpCfg.host,
      port: Number(smtpCfg.port || 465),
      secure: smtpCfg.secure !== false,
      requireTLS: Boolean(smtpCfg.requireTLS),
      auth: authBlock,
      tls: smtpCfg.allowSelfSigned ? { rejectUnauthorized: false } : undefined,
    })
  }

  async testConnection() {
    await this._withImap(async (client) => {
      await client.list()
    })
    const transporter = await this._createTransporter()
    if (typeof transporter.verify === 'function') await transporter.verify()
    return { ok: true, adapter: 'imap-smtp', email: this.account.email }
  }

  async listFolders() {
    return this._withImap(async (client) => {
      const list = await client.list()
      return list.map(f => ({
        id: f.path,
        name: f.name,
        specialUse: f.specialUse || null,
      }))
    })
  }

  async createFolder({ name }) {
    return this._withImap(client => client.mailboxCreate(name))
  }

  async renameFolder({ folderId, name }) {
    return this._withImap(client => client.mailboxRename(folderId, name))
  }

  async deleteFolder({ folderId }) {
    return this._withImap(client => client.mailboxDelete(folderId))
  }

  async listMessages({ folder = 'INBOX', limit = 20 } = {}) {
    return this._withImap(async (client) => {
      const lock = await client.getMailboxLock(folder)
      try {
        const total = client.mailbox?.exists || 0
        if (total === 0) return { items: [] }
        const start = Math.max(1, total - limit + 1)
        const items = []
        for await (const msg of client.fetch(`${start}:${total}`, {
          uid: true,
          envelope: true,
          flags: true,
          internalDate: true,
          bodyStructure: true,
        })) {
          const flags = msg.flags ? [...msg.flags] : []
          items.push({
            id: String(msg.uid),
            threadId: msg.envelope?.inReplyTo || msg.envelope?.messageId || String(msg.uid),
            folder,
            subject: msg.envelope?.subject || '',
            from: formatAddr(msg.envelope?.from),
            to: formatAddr(msg.envelope?.to),
            cc: formatAddr(msg.envelope?.cc),
            date: msg.envelope?.date ? new Date(msg.envelope.date).toISOString() : '',
            snippet: '',
            unread: !flags.includes('\\Seen'),
            starred: flags.includes('\\Flagged'),
            hasAttachments: Boolean(msg.bodyStructure?.childNodes?.some(n => n.disposition === 'attachment')),
          })
        }
        return { items: items.reverse() }
      } finally {
        lock.release()
      }
    })
  }

  async searchMessages({ folder = 'INBOX', query = '', limit = 20 } = {}) {
    return this._withImap(async (client) => {
      const lock = await client.getMailboxLock(folder)
      try {
        const uids = await client.search(query ? { or: [{ subject: query }, { from: query }, { body: query }] } : { all: true }, { uid: true })
        const slice = (uids || []).slice(-limit).reverse()
        if (!slice.length) return { items: [] }
        const items = []
        for await (const msg of client.fetch(slice, { uid: true, envelope: true, flags: true }, { uid: true })) {
          const flags = msg.flags ? [...msg.flags] : []
          items.push({
            id: String(msg.uid),
            threadId: msg.envelope?.inReplyTo || msg.envelope?.messageId || String(msg.uid),
            folder,
            subject: msg.envelope?.subject || '',
            from: formatAddr(msg.envelope?.from),
            to: formatAddr(msg.envelope?.to),
            date: msg.envelope?.date ? new Date(msg.envelope.date).toISOString() : '',
            unread: !flags.includes('\\Seen'),
            starred: flags.includes('\\Flagged'),
          })
        }
        return { items }
      } finally {
        lock.release()
      }
    })
  }

  async getMessage({ folder = 'INBOX', messageId }) {
    return this._withImap(async (client) => {
      const lock = await client.getMailboxLock(folder)
      try {
        const msg = await client.fetchOne(Number(messageId), { uid: true, source: true, flags: true }, { uid: true })
        if (!msg) throw new MailError(ERROR_CODES.ADAPTER_ERROR, `Message ${messageId} not found in ${folder}.`)
        const parsed = await simpleParser(msg.source)
        const flags = msg.flags ? [...msg.flags] : []
        return {
          id: String(msg.uid),
          threadId: parsed.inReplyTo || parsed.messageId || String(msg.uid),
          folder,
          subject: parsed.subject || '',
          from: formatAddr(parsed.from),
          to: formatAddr(parsed.to),
          cc: formatAddr(parsed.cc),
          date: parsed.date ? parsed.date.toISOString() : '',
          unread: !flags.includes('\\Seen'),
          starred: flags.includes('\\Flagged'),
          text: parsed.text || '',
          html: typeof parsed.html === 'string' ? parsed.html : '',
          listUnsubscribe: parsed.headers?.get('list-unsubscribe') || '',
          attachments: (parsed.attachments || []).map((a, idx) => ({
            id: String(idx),
            filename: a.filename || `attachment-${idx}`,
            contentType: a.contentType || 'application/octet-stream',
            size: a.size || a.content?.length || 0,
          })),
          hasAttachments: Boolean(parsed.attachments?.length),
        }
      } finally {
        lock.release()
      }
    })
  }

  async getAttachment({ folder = 'INBOX', messageId, attachmentId }) {
    return this._withImap(async (client) => {
      const lock = await client.getMailboxLock(folder)
      try {
        const msg = await client.fetchOne(Number(messageId), { uid: true, source: true }, { uid: true })
        const parsed = await simpleParser(msg.source)
        const idx = Number(attachmentId)
        const att = (parsed.attachments || [])[idx]
        if (!att) throw new MailError(ERROR_CODES.ADAPTER_ERROR, `Attachment ${attachmentId} not found.`)
        return att.content
      } finally {
        lock.release()
      }
    })
  }

  async createDraft(payload) {
    const raw = buildRfc2822({ from: this.account.email, ...payload })
    return this._withImap(async (client) => {
      const list = await client.list()
      const draftsBox = list.find(f => f.specialUse === '\\Drafts')?.path || 'Drafts'
      const res = await client.append(draftsBox, Buffer.from(raw, 'utf8'), ['\\Draft', '\\Seen'])
      return { ok: true, folder: draftsBox, uid: res?.uid ? String(res.uid) : null }
    })
  }

  async sendMessage({ to, cc, bcc, subject, text, html, attachments, inReplyTo, references }) {
    const transporter = await this._createTransporter()
    const info = await transporter.sendMail({
      from: this.account.displayName ? `"${this.account.displayName}" <${this.account.email}>` : this.account.email,
      to,
      cc,
      bcc,
      subject,
      text,
      html,
      attachments,
      inReplyTo,
      references,
    })
    return { ok: true, messageId: info.messageId, accepted: info.accepted }
  }

  async replyMessage({ folder = 'INBOX', messageId, body, html, replyAll = false }) {
    const orig = await this.getMessage({ folder, messageId })
    const subject = /^re:/i.test(orig.subject) ? orig.subject : `Re: ${orig.subject}`
    const to = [orig.from]
    const cc = replyAll && orig.cc ? orig.cc.split(',').map(s => s.trim()).filter(Boolean) : []
    return this.sendMessage({ to, cc, subject, text: body, html })
  }

  async forwardMessage({ folder = 'INBOX', messageId, to, cc, body = '' }) {
    const orig = await this.getMessage({ folder, messageId })
    const subject = /^fwd:/i.test(orig.subject) ? orig.subject : `Fwd: ${orig.subject}`
    const text = `${body}\n\n---------- Forwarded message ----------\nFrom: ${orig.from}\nDate: ${orig.date}\nSubject: ${orig.subject}\n\n${orig.text || ''}`
    return this.sendMessage({ to, cc, subject, text })
  }

  async setFlags({ folder = 'INBOX', messageIds = [], unread, starred }) {
    return this._withImap(async (client) => {
      const lock = await client.getMailboxLock(folder)
      try {
        const uids = messageIds.map(Number).filter(Number.isFinite)
        if (unread === true) await client.messageFlagsRemove(uids, ['\\Seen'], { uid: true })
        if (unread === false) await client.messageFlagsAdd(uids, ['\\Seen'], { uid: true })
        if (starred === true) await client.messageFlagsAdd(uids, ['\\Flagged'], { uid: true })
        if (starred === false) await client.messageFlagsRemove(uids, ['\\Flagged'], { uid: true })
        return { ok: true, count: uids.length }
      } finally {
        lock.release()
      }
    })
  }

  async moveMessages({ folder = 'INBOX', messageIds = [], targetFolder }) {
    return this._withImap(async (client) => {
      const lock = await client.getMailboxLock(folder)
      try {
        const uids = messageIds.map(Number).filter(Number.isFinite)
        await client.messageMove(uids, targetFolder, { uid: true })
        return { ok: true, count: uids.length }
      } finally {
        lock.release()
      }
    })
  }

  async archiveMessages({ folder = 'INBOX', messageIds = [] }) {
    return this._withImap(async (client) => {
      const list = await client.list()
      const archiveBox = list.find(f => f.specialUse === '\\Archive')?.path || 'Archive'
      const lock = await client.getMailboxLock(folder)
      try {
        await client.messageMove(messageIds.map(Number).filter(Number.isFinite), archiveBox, { uid: true })
        return { ok: true, count: messageIds.length, folder: archiveBox }
      } finally {
        lock.release()
      }
    })
  }

  async trashMessages({ folder = 'INBOX', messageIds = [] }) {
    return this._withImap(async (client) => {
      const list = await client.list()
      const trashBox = list.find(f => f.specialUse === '\\Trash')?.path || 'Trash'
      const lock = await client.getMailboxLock(folder)
      try {
        await client.messageMove(messageIds.map(Number).filter(Number.isFinite), trashBox, { uid: true })
        return { ok: true, count: messageIds.length, folder: trashBox }
      } finally {
        lock.release()
      }
    })
  }

  async deleteMessages({ folder = 'INBOX', messageIds = [] }) {
    return this._withImap(async (client) => {
      const lock = await client.getMailboxLock(folder)
      try {
        await client.messageDelete(messageIds.map(Number).filter(Number.isFinite), { uid: true })
        return { ok: true, count: messageIds.length }
      } finally {
        lock.release()
      }
    })
  }
}
