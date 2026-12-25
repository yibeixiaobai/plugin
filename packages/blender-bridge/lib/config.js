import os from 'node:os'
import path from 'node:path'

export const DEFAULT_HOST = '127.0.0.1'
export const DEFAULT_PORT = 9876
export const DEFAULT_TIMEOUT_MS = 30_000
export const ADDON_FILENAME = 'blender_bridge_addon.py'

export function getBridgeHome() {
  return process.env.BLENDER_BRIDGE_HOME || path.join(os.homedir(), '.blender-bridge')
}

export function getBridgePaths(home = getBridgeHome()) {
  const logsDir = path.join(home, 'logs')
  const capturesDir = path.join(home, 'captures')
  return {
    home,
    logsDir,
    capturesDir,
    auditLogFile: path.join(logsDir, 'audit.jsonl'),
  }
}

export function getSocketConfig() {
  const port = Number.parseInt(process.env.BLENDER_PORT || String(DEFAULT_PORT), 10)
  return {
    host: process.env.BLENDER_HOST || DEFAULT_HOST,
    port: Number.isFinite(port) && port > 0 && port < 65536 ? port : DEFAULT_PORT,
    timeoutMs: Number.parseInt(process.env.BLENDER_TIMEOUT_MS || String(DEFAULT_TIMEOUT_MS), 10) || DEFAULT_TIMEOUT_MS,
  }
}

export function getSafeMode() {
  const raw = String(process.env.BLENDER_SAFE_MODE || 'standard').toLowerCase()
  if (raw === 'strict' || raw === 'standard' || raw === 'unrestricted') return raw
  return 'standard'
}
