import os from 'node:os'
import path from 'node:path'

export const DEFAULT_IPC_POLL_MS = 100
export const DEFAULT_TIMEOUT_MS = 30000
export const DEFAULT_CEP_HEALTH_TIMEOUT_MS = 300
export const DEFAULT_BACKUP_INTERVAL_SEC = 300
export const DEFAULT_BACKUP_KEEP = 10
export const CEP_EXTENSION_ID = 'com.winkoo.ae-bridge'

export function resolveBridgeHome() {
  return process.env.AE_BRIDGE_HOME
    ? path.resolve(process.env.AE_BRIDGE_HOME)
    : path.join(os.homedir(), '.ae-bridge')
}

export function getBridgePaths(home = resolveBridgeHome()) {
  const ipcDir = path.join(home, 'ipc')
  return {
    home,
    ipcDir,
    requestsDir: path.join(ipcDir, 'requests'),
    responsesDir: path.join(ipcDir, 'responses'),
    heartbeatFile: path.join(ipcDir, 'heartbeat.json'),
    cepEndpointFile: path.join(home, 'cep-endpoint.json'),
    backupsDir: path.join(home, 'backups'),
    logsDir: path.join(home, 'logs'),
    auditLogFile: path.join(home, 'logs', 'audit.jsonl'),
    configFile: path.join(home, 'config.json'),
  }
}

export function getTransportMode() {
  const raw = String(process.env.AE_BRIDGE_TRANSPORT || 'auto').toLowerCase()
  if (raw === 'cep' || raw === 'ipc' || raw === 'auto') return raw
  return 'auto'
}

export function getSafeMode() {
  const raw = String(process.env.AE_BRIDGE_SAFE_MODE || 'standard').toLowerCase()
  if (raw === 'strict' || raw === 'standard' || raw === 'unrestricted') return raw
  return 'standard'
}

export function isAutoBackupEnabled() {
  const raw = process.env.AE_BRIDGE_AUTO_BACKUP
  if (raw === undefined) return true
  return raw !== '0' && raw.toLowerCase() !== 'false' && raw.toLowerCase() !== 'off'
}

export function getBackupIntervalSec() {
  const num = Number(process.env.AE_BRIDGE_BACKUP_INTERVAL_SEC)
  if (Number.isFinite(num) && num >= 0) return num
  return DEFAULT_BACKUP_INTERVAL_SEC
}

export function getBackupKeepCount() {
  const num = Number(process.env.AE_BRIDGE_BACKUP_KEEP)
  if (Number.isInteger(num) && num >= 1) return num
  return DEFAULT_BACKUP_KEEP
}
