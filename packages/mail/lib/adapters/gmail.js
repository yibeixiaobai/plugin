import { BaseMailAdapter, buildRfc2822 } from './base.js'
import { refreshAccessToken } from '../oauth.js'
import { ERROR_CODES, MailError } from '../protocol.js'

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me'

function toBase64Url(input) {
  return Buffer.from(input, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(input = '') {
  const padded = String(input).replace(/-/g, '+').replace(/_/g, '/')
  return Buffer.from(padded, 'base64')
}

function getHeader(headers = [], name) {
  const found = headers.find(h => String(h.name || '').toLowerCase() === name.toLowerCase())
  return found?.value || ''
}

function extractBodyAndAttachments(payload, acc = { text: '', html: '', attachments: [] }) {
  if (!payload) return acc
  if (payload.filename && payload.body?.attachmentId) {
    acc.attachments.push({
      id: payload.body.attachmentId,
      filename: payload.filename,
      contentType: payload.mimeType || 'application/octet-stream',
      size: payload.body.size || 0,
    })
  } else if (payload.body?.data) {
    const content = fromBase64Url(payload.body.data).toString('utf8')
    if (payload.mimeType === 'text/html') acc.html += content
    else if (payload.mimeType === 'text/plain') acc.text += content
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) extractBodyAndAttachments(part, acc)
  }
  return acc
}

function normalizeGmailMessage(raw) {
  const headers = raw.payload?.headers || []
  const body = extractBodyAndAttachments(raw.payload)
  const labelIds = raw.labelIds || []
  return {
    id: raw.id,
    threadId: raw.threadId,
    subject: getHeader(headers, 'Subject'),
    from: getHeader(headers, 'From'),
    to: getHeader(headers, 'To'),
    cc: getHeader(headers, 'Cc'),
    date: getHeader(headers, 'Date') || (raw.internalDate ? new Date(Number(raw.internalDate)).toISOString() : ''),
    snippet: raw.snippet || '',
    labels: labelIds,
    unread: labelIds.includes('UNREAD'),
    starred: labelIds.includes('STARRED'),
    listUnsubscribe: getHeader(headers, 'List-Unsubscribe'),
    text: body.text,
    html: body.html,
    attachments: body.attachments,
    hasAttachments: body.attachments.length > 0,
  }
}

export class GmailAdapter extends BaseMailAdapter {
  constructor(opts) {
    super(opts)
    this.fetchImpl = opts.fetchImpl || fetch
  }

  async _getAccessToken() {
    let secret = await this.getSecret()
    if (!secret) throw new MailError(ERROR_CODES.AUTH_FAILED, `No credentials stored for Gmail account "${this.account.id}".`)
    if (typeof secret === 'string') return secret
    if (secret.expiresAt && Date.now() > secret.expiresAt - 60_000 && secret.refreshToken) {
      const refreshed = await refreshAccessToken({
        provider: 'gmail',
        token: secret,
        fetchImpl: this.fetchImpl,
      })
      if (typeof this.updateSecret === 'function') await this.updateSecret(refreshed)
      secret = refreshed
    }
    return secret.accessToken
  }

  async _req(endpoint, options = {}) {
    const token = await this._getAccessToken()
    const res = await this.fetchImpl(`${GMAIL_API_BASE}${endpoint}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    })
    if (res.status === 204) return null
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new MailError(
        res.status === 401 ? ERROR_CODES.AUTH_FAILED : ERROR_CODES.ADAPTER_ERROR,
        `Gmail API error (${res.status}): ${data?.error?.message || res.statusText}`,
      )
    }
    return data
  }

  async testConnection() {
    const profile = await this._req('/profile')
    return { ok: true, adapter: 'gmail', email: profile.emailAddress, messagesTotal: profile.messagesTotal }
  }

  async listFolders() {
    const data = await this._req('/labels')
    return (data.labels || []).map(l => ({
      id: l.id,
      name: l.name,
      type: l.type,
      unread: l.messagesUnread,
      total: l.messagesTotal,
    }))
  }

  async createFolder({ name }) {
    return this._req('/labels', {
      method: 'POST',
      body: JSON.stringify({ name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }),
    })
  }

  async deleteFolder({ folderId }) {
    await this._req(`/labels/${encodeURIComponent(folderId)}`, { method: 'DELETE' })
    return { ok: true }
  }

  async listMessages({ folder = 'INBOX', limit = 20, query = '' } = {}) {
    const params = new URLSearchParams({ maxResults: String(Math.min(limit, 100)) })
    if (query) params.set('q', query)
    else if (folder) params.set('labelIds', folder)

    const list = await this._req(`/messages?${params.toString()}`)
    const ids = (list.messages || []).map(m => m.id)
    const items = await Promise.all(ids.map(async (id) => {
      const msg = await this._req(`/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`)
      return normalizeGmailMessage(msg)
    }))
    return { items, nextPageToken: list.nextPageToken || null }
  }

  async searchMessages({ query = '', limit = 20 } = {}) {
    return this.listMessages({ folder: '', query, limit })
  }

  async getMessage({ messageId }) {
    const msg = await this._req(`/messages/${encodeURIComponent(messageId)}?format=full`)
    return normalizeGmailMessage(msg)
  }

  async getThread({ threadId }) {
    const data = await this._req(`/threads/${encodeURIComponent(threadId)}?format=full`)
    return {
      id: data.id,
      messages: (data.messages || []).map(normalizeGmailMessage),
    }
  }

  async getAttachment({ messageId, attachmentId }) {
    const data = await this._req(`/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`)
    return fromBase64Url(data.data || '')
  }

  async listDrafts({ limit = 20 } = {}) {
    const data = await this._req(`/drafts?maxResults=${Math.min(limit, 100)}`)
    return { items: data.drafts || [] }
  }

  async createDraft(payload) {
    const raw = toBase64Url(buildRfc2822({ from: this.account.email, ...payload }))
    return this._req('/drafts', {
      method: 'POST',
      body: JSON.stringify({ message: { raw, ...(payload.threadId ? { threadId: payload.threadId } : {}) } }),
    })
  }

  async updateDraft({ draftId, ...payload }) {
    const raw = toBase64Url(buildRfc2822({ from: this.account.email, ...payload }))
    return this._req(`/drafts/${encodeURIComponent(draftId)}`, {
      method: 'PUT',
      body: JSON.stringify({ message: { raw } }),
    })
  }

  async deleteDraft({ draftId }) {
    await this._req(`/drafts/${encodeURIComponent(draftId)}`, { method: 'DELETE' })
    return { ok: true }
  }

  async sendMessage(payload) {
    const raw = toBase64Url(buildRfc2822({ from: this.account.email, ...payload }))
    return this._req('/messages/send', {
      method: 'POST',
      body: JSON.stringify({ raw, ...(payload.threadId ? { threadId: payload.threadId } : {}) }),
    })
  }

  async replyMessage({ messageId, body, html, replyAll = false }) {
    const orig = await this.getMessage({ messageId })
    const subject = /^re:/i.test(orig.subject) ? orig.subject : `Re: ${orig.subject}`
    const to = [orig.from]
    const cc = replyAll && orig.cc ? orig.cc.split(',').map(s => s.trim()).filter(Boolean) : []
    return this.sendMessage({ to, cc, subject, text: body, html, threadId: orig.threadId })
  }

  async forwardMessage({ messageId, to, cc, body = '' }) {
    const orig = await this.getMessage({ messageId })
    const subject = /^fwd:/i.test(orig.subject) ? orig.subject : `Fwd: ${orig.subject}`
    const text = `${body}\n\n---------- Forwarded message ----------\nFrom: ${orig.from}\nDate: ${orig.date}\nSubject: ${orig.subject}\n\n${orig.text || ''}`
    return this.sendMessage({ to, cc, subject, text })
  }

  async setFlags({ messageIds = [], unread, starred }) {
    const addLabelIds = []
    const removeLabelIds = []
    if (unread === true) addLabelIds.push('UNREAD')
    if (unread === false) removeLabelIds.push('UNREAD')
    if (starred === true) addLabelIds.push('STARRED')
    if (starred === false) removeLabelIds.push('STARRED')
    return this._req('/messages/batchModify', {
      method: 'POST',
      body: JSON.stringify({ ids: messageIds, addLabelIds, removeLabelIds }),
    })
  }

  async moveMessages({ messageIds = [], targetFolder, sourceFolder }) {
    return this._req('/messages/batchModify', {
      method: 'POST',
      body: JSON.stringify({
        ids: messageIds,
        addLabelIds: [targetFolder],
        removeLabelIds: sourceFolder ? [sourceFolder] : [],
      }),
    })
  }

  async archiveMessages({ messageIds = [] }) {
    return this._req('/messages/batchModify', {
      method: 'POST',
      body: JSON.stringify({ ids: messageIds, removeLabelIds: ['INBOX'] }),
    })
  }

  async trashMessages({ messageIds = [] }) {
    await Promise.all(messageIds.map(id => this._req(`/messages/${encodeURIComponent(id)}/trash`, { method: 'POST' })))
    return { ok: true, count: messageIds.length }
  }

  async deleteMessages({ messageIds = [] }) {
    return this._req('/messages/batchDelete', {
      method: 'POST',
      body: JSON.stringify({ ids: messageIds }),
    })
  }

  async listRules() {
    const data = await this._req('/settings/filters')
    return data.filter || []
  }

  async createRule({ criteria, action }) {
    return this._req('/settings/filters', {
      method: 'POST',
      body: JSON.stringify({ criteria, action }),
    })
  }

  async deleteRule({ ruleId }) {
    await this._req(`/settings/filters/${encodeURIComponent(ruleId)}`, { method: 'DELETE' })
    return { ok: true }
  }
}
