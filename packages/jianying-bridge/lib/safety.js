import { appendFile, mkdir } from 'node:fs/promises'
import { getBridgePaths, getSafeMode } from './config.js'
import { BridgeError, ERROR_CODES } from './protocol.js'

export class SafetyGuard {
  constructor(options = {}) {
    this.paths = options.paths ?? getBridgePaths()
    this.safeMode = options.safeMode ?? getSafeMode()
  }

  checkToolCall(tool, args = {}) {
    if (tool.dangerous && this.safeMode === 'strict' && args.confirm !== true) {
      throw new BridgeError(
        ERROR_CODES.SAFETY_BLOCKED,
        `Tool "${tool.name}" is marked dangerous and requires confirm: true in strict mode.`,
        { details: { safeMode: this.safeMode, tool: tool.name } },
      )
    }
    return { allowed: true, warnings: [] }
  }

  async logAudit(entry) {
    try {
      await mkdir(this.paths.logsDir, { recursive: true })
      await appendFile(this.paths.auditLogFile, JSON.stringify({
        ts: new Date().toISOString(),
        safeMode: this.safeMode,
        ...entry,
      }) + '\n', 'utf8')
    } catch {
      // Never fail draft ops on audit write error
    }
  }
}
