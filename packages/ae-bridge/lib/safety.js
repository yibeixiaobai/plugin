import { appendFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import {
  getBackupIntervalSec,
  getBridgePaths,
  getSafeMode,
  isAutoBackupEnabled,
} from './config.js'
import { BridgeError, ERROR_CODES } from './protocol.js'

const DANGEROUS_JSX_PATTERNS = [
  { pattern: /\bsystem\.callSystem\s*\(/i, label: 'system.callSystem()' },
  { pattern: /\.remove\s*\(\s*\)/i, label: '.remove()' },
  { pattern: /\bFile\s*\([^)]*\)\s*\.open\s*\(\s*['"]w/i, label: 'File.open("w")' },
  { pattern: /\bapp\.project\.close\s*\(/i, label: 'app.project.close()' },
]

export class SafetyGuard {
  constructor(options = {}) {
    this.paths = options.paths ?? getBridgePaths()
    this.safeMode = options.safeMode ?? getSafeMode()
    this.autoBackup = options.autoBackup ?? isAutoBackupEnabled()
    this.backupIntervalSec = options.backupIntervalSec ?? getBackupIntervalSec()
    this.lastBackupAt = 0
  }

  inspectJsx(code) {
    const warnings = []
    if (typeof code !== 'string') return warnings
    for (const rule of DANGEROUS_JSX_PATTERNS) {
      if (rule.pattern.test(code)) {
        warnings.push(`Detected potentially destructive ExtendScript call: ${rule.label}`)
      }
    }
    return warnings
  }

  checkToolCall(tool, args = {}) {
    const warnings = []
    const isDangerous = Boolean(tool.dangerous)

    if (tool.name === 'execute_jsx' && typeof args.code === 'string') {
      warnings.push(...this.inspectJsx(args.code))
    }

    if (isDangerous && this.safeMode === 'strict' && args.confirm !== true) {
      throw new BridgeError(
        ERROR_CODES.SAFETY_BLOCKED,
        `Tool "${tool.name}" is marked dangerous and requires confirm: true in strict mode.`,
        { details: { safeMode: this.safeMode, tool: tool.name, warnings } },
      )
    }

    if (tool.name === 'execute_jsx' && this.safeMode === 'standard' && warnings.length > 0 && args.confirm !== true) {
      throw new BridgeError(
        ERROR_CODES.SAFETY_BLOCKED,
        `Potentially destructive ExtendScript blocked in standard mode (${warnings.join('; ')}). Pass confirm: true to proceed.`,
        { details: { safeMode: this.safeMode, tool: tool.name, warnings } },
      )
    }

    return { allowed: true, warnings }
  }

  shouldTriggerBackup(tool) {
    if (!this.autoBackup) return false
    if (!tool || tool.readOnly) return false
    if (tool.name === 'backup_project' || tool.name === 'ping_ae' || tool.name === 'get_ae_status') return false
    const elapsedSec = (Date.now() - this.lastBackupAt) / 1000
    return elapsedSec >= this.backupIntervalSec
  }

  markBackupDone(now = Date.now()) {
    this.lastBackupAt = now
  }

  async logAudit(entry) {
    try {
      await mkdir(this.paths.logsDir, { recursive: true })
      const line = JSON.stringify({
        ts: new Date().toISOString(),
        safeMode: this.safeMode,
        ...entry,
      }) + '\n'
      await appendFile(this.paths.auditLogFile, line, 'utf8')
    } catch {
      // Never fail primary AE operations due to audit log write errors
    }
  }
}

export function formatBackupFilename(projectName = 'project', now = new Date()) {
  const safeName = String(projectName).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 48) || 'project'
  const stamp = now.toISOString().replace(/[:.]/g, '-')
  return `${safeName}_${stamp}.aep`
}

export function resolveBackupPath(backupsDir, projectName, now = new Date()) {
  return path.join(backupsDir, formatBackupFilename(projectName, now))
}
