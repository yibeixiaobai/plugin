import { appendFile, mkdir } from 'node:fs/promises'
import { getBridgePaths, getSafeMode } from './config.js'
import { BridgeError, ERROR_CODES } from './protocol.js'

const DANGEROUS_PYTHON_PATTERNS = [
  { pattern: /\bos\.system\s*\(/i, label: 'os.system()' },
  { pattern: /\bsubprocess\.(run|Popen|call|check_output)\s*\(/i, label: 'subprocess.*()' },
  { pattern: /\bshutil\.rmtree\s*\(/i, label: 'shutil.rmtree()' },
  { pattern: /\bos\.(remove|unlink)\s*\(/i, label: 'os.remove()/unlink()' },
  { pattern: /\bbpy\.ops\.wm\.quit_blender\s*\(/i, label: 'bpy.ops.wm.quit_blender()' },
  { pattern: /\bbpy\.ops\.wm\.read_factory_settings\s*\(/i, label: 'bpy.ops.wm.read_factory_settings()' },
]

export class SafetyGuard {
  constructor(options = {}) {
    this.paths = options.paths ?? getBridgePaths()
    this.safeMode = options.safeMode ?? getSafeMode()
  }

  inspectPython(code) {
    const warnings = []
    if (typeof code !== 'string') return warnings
    for (const rule of DANGEROUS_PYTHON_PATTERNS) {
      if (rule.pattern.test(code)) {
        warnings.push(`Detected potentially destructive Python call: ${rule.label}`)
      }
    }
    return warnings
  }

  checkToolCall(tool, args = {}) {
    const warnings = []
    const isDangerous = Boolean(tool.dangerous)

    if (tool.name === 'execute_python' && typeof args.code === 'string') {
      warnings.push(...this.inspectPython(args.code))
    }

    if (isDangerous && this.safeMode === 'strict' && args.confirm !== true) {
      throw new BridgeError(
        ERROR_CODES.SAFETY_BLOCKED,
        `Tool "${tool.name}" is marked dangerous and requires confirm: true in strict mode.`,
        { details: { safeMode: this.safeMode, tool: tool.name, warnings } },
      )
    }

    if (tool.name === 'execute_python' && this.safeMode === 'standard' && warnings.length > 0 && args.confirm !== true) {
      throw new BridgeError(
        ERROR_CODES.SAFETY_BLOCKED,
        `Potentially destructive Python blocked in standard mode (${warnings.join('; ')}). Pass confirm: true to proceed.`,
        { details: { safeMode: this.safeMode, tool: tool.name, warnings } },
      )
    }

    return { allowed: true, warnings }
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
      // Never fail Blender operations due to audit log write errors
    }
  }
}
