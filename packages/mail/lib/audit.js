import { appendFile, mkdir, readFile, rename, stat } from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_MAX_AUDIT_BYTES, getMailPaths } from './config.js'

function pickSafeSummary(entry = {}) {
  return {
    ts: entry.ts || new Date().toISOString(),
    actor: String(entry.actor || 'mcp'),
    accountId: entry.accountId ? String(entry.accountId) : null,
    tool: entry.tool ? String(entry.tool) : null,
    capability: entry.capability ? String(entry.capability) : null,
    decision: String(entry.decision || 'allow'),
    ruleHit: entry.ruleHit || null,
    outcome: entry.outcome || null,
    targetCount: typeof entry.targetCount === 'number' ? entry.targetCount : undefined,
    subjectPreview: entry.subjectPreview ? String(entry.subjectPreview).slice(0, 80) : undefined,
    errorCode: entry.errorCode || undefined,
  }
}

export class AuditLogger {
  constructor(options = {}) {
    this.paths = options.paths || getMailPaths(options.home)
    this.maxBytes = options.maxBytes || DEFAULT_MAX_AUDIT_BYTES
  }

  async _rotateIfNeeded() {
    try {
      const info = await stat(this.paths.auditLogFile)
      if (info.size >= this.maxBytes) {
        const archivePath = `${this.paths.auditLogFile}.${Date.now()}.bak`
        await rename(this.paths.auditLogFile, archivePath)
      }
    } catch {
      // File may not exist yet
    }
  }

  async log(entry) {
    try {
      await mkdir(this.paths.logsDir, { recursive: true })
      await this._rotateIfNeeded()
      const safe = pickSafeSummary(entry)
      await appendFile(this.paths.auditLogFile, `${JSON.stringify(safe)}\n`, { encoding: 'utf8', mode: 0o600 })
      return safe
    } catch {
      // Audit failures must not crash primary flows
      return null
    }
  }

  async query({ accountId, decision, limit = 50 } = {}) {
    let raw
    try {
      raw = await readFile(this.paths.auditLogFile, 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') return []
      throw err
    }
    const lines = raw.trim().split('\n').filter(Boolean)
    const items = []
    for (let i = lines.length - 1; i >= 0 && items.length < limit; i--) {
      try {
        const obj = JSON.parse(lines[i])
        if (accountId && obj.accountId !== accountId) continue
        if (decision && obj.decision !== decision) continue
        items.push(obj)
      } catch {
        // skip malformed line
      }
    }
    return items
  }
}
