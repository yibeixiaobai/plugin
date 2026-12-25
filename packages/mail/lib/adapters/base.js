import { ERROR_CODES, MailError } from '../protocol.js'

/**
 * Abstract base adapter defining the unified contract for Gmail REST,
 * Microsoft Graph, and IMAP/SMTP adapters.
 */
export class BaseMailAdapter {
  constructor({ account, getSecret, updateSecret }) {
    this.account = account
    this.getSecret = getSecret
    this.updateSecret = updateSecret
  }

  _unsupported(feature) {
    throw new MailError(
      ERROR_CODES.UNSUPPORTED_CAPABILITY,
      `Adapter "${this.account.adapter}" does not support "${feature}".`,
    )
  }

  async testConnection() { this._unsupported('testConnection') }
  async listFolders() { this._unsupported('listFolders') }
  async createFolder() { this._unsupported('createFolder') }
  async renameFolder() { this._unsupported('renameFolder') }
  async deleteFolder() { this._unsupported('deleteFolder') }
  async listMessages() { this._unsupported('listMessages') }
  async searchMessages() { this._unsupported('searchMessages') }
  async getMessage() { this._unsupported('getMessage') }
  async getThread() { this._unsupported('getThread') }
  async getAttachment() { this._unsupported('getAttachment') }
  async listDrafts() { this._unsupported('listDrafts') }
  async createDraft() { this._unsupported('createDraft') }
  async updateDraft() { this._unsupported('updateDraft') }
  async deleteDraft() { this._unsupported('deleteDraft') }
  async sendMessage() { this._unsupported('sendMessage') }
  async replyMessage() { this._unsupported('replyMessage') }
  async forwardMessage() { this._unsupported('forwardMessage') }
  async setFlags() { this._unsupported('setFlags') }
  async moveMessages() { this._unsupported('moveMessages') }
  async archiveMessages() { this._unsupported('archiveMessages') }
  async trashMessages() { this._unsupported('trashMessages') }
  async deleteMessages() { this._unsupported('deleteMessages') }
  async listRules() { this._unsupported('listRules') }
  async createRule() { this._unsupported('createRule') }
  async deleteRule() { this._unsupported('deleteRule') }
  async unsubscribe() { this._unsupported('unsubscribe') }
}

export function buildRfc2822({ from, to = [], cc = [], bcc = [], subject = '', text = '', html = '', inReplyTo, references }) {
  const encodeHeader = (str) => {
    const s = String(str || '')
    if (/^[\x20-\x7e]*$/.test(s)) return s
    return `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`
  }
  const joinAddr = (val) => (Array.isArray(val) ? val.filter(Boolean).join(', ') : String(val || ''))

  const headers = []
  if (from) headers.push(`From: ${from}`)
  if (to?.length) headers.push(`To: ${joinAddr(to)}`)
  if (cc?.length) headers.push(`Cc: ${joinAddr(cc)}`)
  if (bcc?.length) headers.push(`Bcc: ${joinAddr(bcc)}`)
  headers.push(`Subject: ${encodeHeader(subject)}`)
  headers.push('MIME-Version: 1.0')
  if (inReplyTo) headers.push(`In-Reply-To: ${inReplyTo}`)
  if (references) headers.push(`References: ${Array.isArray(references) ? references.join(' ') : references}`)

  if (html && text) {
    const boundary = `winkoo_${Date.now().toString(16)}`
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`)
    return [
      ...headers,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(text, 'utf8').toString('base64'),
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(html, 'utf8').toString('base64'),
      `--${boundary}--`,
    ].join('\r\n')
  }

  if (html) {
    headers.push('Content-Type: text/html; charset="UTF-8"')
    headers.push('Content-Transfer-Encoding: base64')
    return [...headers, '', Buffer.from(html, 'utf8').toString('base64')].join('\r\n')
  }

  headers.push('Content-Type: text/plain; charset="UTF-8"')
  headers.push('Content-Transfer-Encoding: base64')
  return [...headers, '', Buffer.from(text || '', 'utf8').toString('base64')].join('\r\n')
}
