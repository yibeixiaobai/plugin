import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { getMailPaths } from './config.js'

/**
 * Lightweight local metadata index (headers, snippets, thread IDs — never full bodies).
 * Uses Node.js built-in `node:sqlite` on Node 22+ with automatic JSON fallback on older Node.
 */
export class MetadataIndexStore {
  constructor(options = {}) {
    this.paths = options.paths || getMailPaths(options.home)
    this.backend = null
    this.db = null
    this.jsonMap = null
    this.initPromise = null
  }

  async _ensureInit() {
    if (this.backend) return
    if (!this.initPromise) {
      this.initPromise = this._init()
    }
    await this.initPromise
  }

  async _init() {
    await mkdir(this.paths.home, { recursive: true })
    try {
      const sqlite = await import('node:sqlite')
      if (sqlite?.DatabaseSync) {
        const db = new sqlite.DatabaseSync(this.paths.sqliteIndexFile)
        db.exec(`
          CREATE TABLE IF NOT EXISTS messages (
            key TEXT PRIMARY KEY,
            accountId TEXT NOT NULL,
            id TEXT NOT NULL,
            threadId TEXT,
            folder TEXT,
            fromAddr TEXT,
            toAddr TEXT,
            subject TEXT,
            date TEXT,
            snippet TEXT,
            unread INTEGER,
            starred INTEGER,
            hasAttachments INTEGER,
            updatedAt TEXT
          );
          CREATE INDEX IF NOT EXISTS idx_messages_account_date ON messages(accountId, date DESC);
        `)
        this.db = db
        this.backend = 'sqlite'
        return
      }
    } catch {
      // Fallback to JSON index on Node 18/20
    }
    this.backend = 'json'
    this.jsonMap = await this._readJson()
  }

  async _readJson() {
    try {
      const raw = await readFile(this.paths.jsonIndexFile, 'utf8')
      return JSON.parse(raw)
    } catch (err) {
      if (err.code === 'ENOENT') return {}
      return {}
    }
  }

  async _writeJson() {
    await mkdir(path.dirname(this.paths.jsonIndexFile), { recursive: true })
    const tmp = `${this.paths.jsonIndexFile}.${crypto.randomBytes(4).toString('hex')}.tmp`
    await writeFile(tmp, JSON.stringify(this.jsonMap || {}), { mode: 0o600 })
    await rename(tmp, this.paths.jsonIndexFile)
  }

  async upsertMessages(accountId, folder, items = []) {
    await this._ensureInit()
    const now = new Date().toISOString()
    if (this.backend === 'sqlite') {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO messages
        (key, accountId, id, threadId, folder, fromAddr, toAddr, subject, date, snippet, unread, starred, hasAttachments, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      for (const m of items) {
        const key = `${accountId}:${m.id}`
        stmt.run(
          key,
          accountId,
          String(m.id),
          String(m.threadId || m.id),
          String(m.folder || folder || 'INBOX'),
          String(m.from || ''),
          String(m.to || ''),
          String(m.subject || ''),
          String(m.date || ''),
          String(m.snippet || '').slice(0, 300),
          m.unread ? 1 : 0,
          m.starred ? 1 : 0,
          m.hasAttachments ? 1 : 0,
          now,
        )
      }
      return
    }
    for (const m of items) {
      const key = `${accountId}:${m.id}`
      this.jsonMap[key] = {
        key,
        accountId,
        id: String(m.id),
        threadId: String(m.threadId || m.id),
        folder: String(m.folder || folder || 'INBOX'),
        from: String(m.from || ''),
        to: String(m.to || ''),
        subject: String(m.subject || ''),
        date: String(m.date || ''),
        snippet: String(m.snippet || '').slice(0, 300),
        unread: Boolean(m.unread),
        starred: Boolean(m.starred),
        hasAttachments: Boolean(m.hasAttachments),
        updatedAt: now,
      }
    }
    await this._writeJson()
  }

  async query({ accountId, query = '', limit = 50 } = {}) {
    await this._ensureInit()
    const q = String(query || '').trim().toLowerCase()
    if (this.backend === 'sqlite') {
      const sql = accountId
        ? 'SELECT * FROM messages WHERE accountId = ? ORDER BY date DESC LIMIT ?'
        : 'SELECT * FROM messages ORDER BY date DESC LIMIT ?'
      const rows = accountId
        ? this.db.prepare(sql).all(accountId, limit * 3)
        : this.db.prepare(sql).all(limit * 3)
      const mapped = rows.map(r => ({
        accountId: r.accountId,
        id: r.id,
        threadId: r.threadId,
        folder: r.folder,
        from: r.fromAddr,
        to: r.toAddr,
        subject: r.subject,
        date: r.date,
        snippet: r.snippet,
        unread: Boolean(r.unread),
        starred: Boolean(r.starred),
        hasAttachments: Boolean(r.hasAttachments),
      }))
      return q
        ? mapped.filter(m => `${m.subject} ${m.from} ${m.to} ${m.snippet}`.toLowerCase().includes(q)).slice(0, limit)
        : mapped.slice(0, limit)
    }
    let items = Object.values(this.jsonMap || {})
    if (accountId) items = items.filter(m => m.accountId === accountId)
    if (q) items = items.filter(m => `${m.subject} ${m.from} ${m.to} ${m.snippet}`.toLowerCase().includes(q))
    items.sort((a, b) => String(b.date).localeCompare(String(a.date)))
    return items.slice(0, limit)
  }

  async getStats() {
    await this._ensureInit()
    let count = 0
    let bytes = 0
    if (this.backend === 'sqlite') {
      const row = this.db.prepare('SELECT COUNT(*) as c FROM messages').get()
      count = Number(row?.c || 0)
      try {
        bytes = (await stat(this.paths.sqliteIndexFile)).size
      } catch {
        bytes = 0
      }
    } else {
      count = Object.keys(this.jsonMap || {}).length
      try {
        bytes = (await stat(this.paths.jsonIndexFile)).size
      } catch {
        bytes = 0
      }
    }
    return { backend: this.backend, count, bytes }
  }

  async clear() {
    await this._ensureInit()
    if (this.backend === 'sqlite') {
      this.db.exec('DELETE FROM messages')
    } else {
      this.jsonMap = {}
      await rm(this.paths.jsonIndexFile, { force: true })
    }
    return { ok: true }
  }

  close() {
    if (this.db && typeof this.db.close === 'function') {
      this.db.close()
      this.db = null
    }
  }
}
