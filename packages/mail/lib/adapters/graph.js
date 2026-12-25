import { BaseMailAdapter } from './base.js'
import { refreshAccessToken } from '../oauth.js'
import { ERROR_CODES, MailError } from '../protocol.js'

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'

function formatRecipients(list) {
  const arr = Array.isArray(list) ? list : (list ? String(list).split(',') : [])
  return arr
    .map(s => String(s).trim())
    .filter(Boolean)
    .map(address => ({ emailAddress: { address } }))
}

function normalizeGraphMessage(m) {
  return {
    id: m.id,
    threadId: m.conversationId || m.id,
    subject: m.subject || '',
    from: m.from?.emailAddress?.address || '',
    to: (m.toRecipients || []).map(r => r.emailAddress?.address).filter(Boolean).join(', '),
    cc: (m.ccRecipients || []).map(r => r.emailAddress?.address).filter(Boolean).join(', '),
    date: m.receivedDateTime || m.sentDateTime || '',
    snippet: m.bodyPreview || '',
    unread: m.isRead === false,
    starred: m.flag?.flagStatus === 'flagged',
    text: m.body?.contentType === 'text' ? (m.body.content || '') : '',
    html: m.body?.contentType === 'html' ? (m.body.content || '') : '',
    hasAttachments: Boolean(m.hasAttachments),
    attachments: (m.attachments || []).map(a => ({
      id: a.id,
      filename: a.name,
      contentType: a.contentType || 'application/octet-stream',
      size: a.size || 0,
    })),
  }
}

export class GraphAdapter extends BaseMailAdapter {
  constructor(opts) {
    super(opts)
    this.fetchImpl = opts.fetchImpl || fetch
  }

  async _getAccessToken() {
    let secret = await this.getSecret()
    if (!secret) throw new MailError(ERROR_CODES.AUTH_FAILED, `No credentials stored for Microsoft Graph account "${this.account.id}".`)
    if (typeof secret === 'string') return secret
    if (secret.expiresAt && Date.now() > secret.expiresAt - 60_000 && secret.refreshToken) {
      const refreshed = await refreshAccessToken({
        provider: 'graph',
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
    const res = await this.fetchImpl(`${GRAPH_BASE}${endpoint}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    })
    if (res.status === 204 || res.status === 202) return { ok: true }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new MailError(
        res.status === 401 ? ERROR_CODES.AUTH_FAILED : ERROR_CODES.ADAPTER_ERROR,
        `Microsoft Graph error (${res.status}): ${data?.error?.message || res.statusText}`,
      )
    }
    return data
  }

  async testConnection() {
    const me = await this._req('/me?$select=mail,userPrincipalName,displayName')
    return { ok: true, adapter: 'graph', email: me.mail || me.userPrincipalName, displayName: me.displayName }
  }

  async listFolders() {
    const data = await this._req('/me/mailFolders?$top=50')
    return (data.value || []).map(f => ({
      id: f.id,
      name: f.displayName,
      unread: f.unreadItemCount,
      total: f.totalItemCount,
    }))
  }

  async createFolder({ name }) {
    return this._req('/me/mailFolders', {
      method: 'POST',
      body: JSON.stringify({ displayName: name }),
    })
  }

  async renameFolder({ folderId, name }) {
    return this._req(`/me/mailFolders/${encodeURIComponent(folderId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ displayName: name }),
    })
  }

  async deleteFolder({ folderId }) {
    return this._req(`/me/mailFolders/${encodeURIComponent(folderId)}`, { method: 'DELETE' })
  }

  async listMessages({ folder = 'inbox', limit = 20 } = {}) {
    const top = Math.min(limit, 100)
    const data = await this._req(`/me/mailFolders/${encodeURIComponent(folder)}/messages?$top=${top}&$orderby=receivedDateTime%20desc&$select=id,conversationId,subject,from,toRecipients,ccRecipients,receivedDateTime,bodyPreview,isRead,flag,hasAttachments`)
    return {
      items: (data.value || []).map(normalizeGraphMessage),
      nextPageToken: data['@odata.nextLink'] || null,
    }
  }

  async searchMessages({ query = '', limit = 20 } = {}) {
    const top = Math.min(limit, 50)
    const q = encodeURIComponent(`"${String(query).replace(/"/g, '')}"`)
    const data = await this._req(`/me/messages?$search=${q}&$top=${top}`)
    return { items: (data.value || []).map(normalizeGraphMessage) }
  }

  async getMessage({ messageId }) {
    const m = await this._req(`/me/messages/${encodeURIComponent(messageId)}?$expand=attachments($select=id,name,contentType,size)`)
    return normalizeGraphMessage(m)
  }

  async getThread({ threadId }) {
    const filter = encodeURIComponent(`conversationId eq '${String(threadId).replace(/'/g, "''")}'`)
    const data = await this._req(`/me/messages?$filter=${filter}&$orderby=receivedDateTime%20asc`)
    return {
      id: threadId,
      messages: (data.value || []).map(normalizeGraphMessage),
    }
  }

  async getAttachment({ messageId, attachmentId }) {
    const data = await this._req(`/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`)
    return Buffer.from(data.contentBytes || '', 'base64')
  }

  async listDrafts({ limit = 20 } = {}) {
    return this.listMessages({ folder: 'drafts', limit })
  }

  async createDraft({ to, cc, bcc, subject, text, html }) {
    return this._req('/me/messages', {
      method: 'POST',
      body: JSON.stringify({
        subject: subject || '',
        body: { contentType: html ? 'HTML' : 'Text', content: html || text || '' },
        toRecipients: formatRecipients(to),
        ccRecipients: formatRecipients(cc),
        bccRecipients: formatRecipients(bcc),
      }),
    })
  }

  async deleteDraft({ draftId }) {
    return this._req(`/me/messages/${encodeURIComponent(draftId)}`, { method: 'DELETE' })
  }

  async sendMessage({ to, cc, bcc, subject, text, html }) {
    return this._req('/me/sendMail', {
      method: 'POST',
      body: JSON.stringify({
        message: {
          subject: subject || '',
          body: { contentType: html ? 'HTML' : 'Text', content: html || text || '' },
          toRecipients: formatRecipients(to),
          ccRecipients: formatRecipients(cc),
          bccRecipients: formatRecipients(bcc),
        },
        saveToSentItems: true,
      }),
    })
  }

  async replyMessage({ messageId, body, replyAll = false }) {
    const endpoint = replyAll ? 'replyAll' : 'reply'
    return this._req(`/me/messages/${encodeURIComponent(messageId)}/${endpoint}`, {
      method: 'POST',
      body: JSON.stringify({ comment: body || '' }),
    })
  }

  async forwardMessage({ messageId, to, body = '' }) {
    return this._req(`/me/messages/${encodeURIComponent(messageId)}/forward`, {
      method: 'POST',
      body: JSON.stringify({ comment: body, toRecipients: formatRecipients(to) }),
    })
  }

  async setFlags({ messageIds = [], unread, starred }) {
    const patch = {}
    if (typeof unread === 'boolean') patch.isRead = !unread
    if (typeof starred === 'boolean') patch.flag = { flagStatus: starred ? 'flagged' : 'notFlagged' }
    await Promise.all(messageIds.map(id => this._req(`/me/messages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })))
    return { ok: true, count: messageIds.length }
  }

  async moveMessages({ messageIds = [], targetFolder }) {
    await Promise.all(messageIds.map(id => this._req(`/me/messages/${encodeURIComponent(id)}/move`, {
      method: 'POST',
      body: JSON.stringify({ destinationId: targetFolder }),
    })))
    return { ok: true, count: messageIds.length }
  }

  async archiveMessages({ messageIds = [] }) {
    return this.moveMessages({ messageIds, targetFolder: 'archive' })
  }

  async trashMessages({ messageIds = [] }) {
    return this.moveMessages({ messageIds, targetFolder: 'deleteditems' })
  }

  async deleteMessages({ messageIds = [] }) {
    await Promise.all(messageIds.map(id => this._req(`/me/messages/${encodeURIComponent(id)}`, { method: 'DELETE' })))
    return { ok: true, count: messageIds.length }
  }

  async listRules() {
    const data = await this._req('/me/mailFolders/inbox/messageRules')
    return data.value || []
  }

  async deleteRule({ ruleId }) {
    return this._req(`/me/mailFolders/inbox/messageRules/${encodeURIComponent(ruleId)}`, { method: 'DELETE' })
  }
}
