import os from 'node:os'
import path from 'node:path'

export const WORKER_SCRIPT_FILENAME = 'resolve_bridge_worker.py'
export const DEFAULT_TIMEOUT_MS = 30_000

export function getBridgeHome() {
  return process.env.RESOLVE_BRIDGE_HOME || path.join(os.homedir(), '.resolve-bridge')
}

export function getBridgePaths(home = getBridgeHome()) {
  const queueDir = path.join(home, 'queue')
  const logsDir = path.join(home, 'logs')
  return {
    home,
    queueDir,
    requestsDir: path.join(queueDir, 'requests'),
    responsesDir: path.join(queueDir, 'responses'),
    heartbeatFile: path.join(home, 'heartbeat.json'),
    logsDir,
    auditLogFile: path.join(logsDir, 'audit.jsonl'),
  }
}

export function getTransportMode() {
  const raw = String(process.env.RESOLVE_TRANSPORT || 'auto').toLowerCase()
  if (raw === 'auto' || raw === 'direct' || raw === 'ipc') return raw
  return 'auto'
}

export function getPythonCommand() {
  return process.env.RESOLVE_PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
}

export function getSafeMode() {
  const raw = String(process.env.RESOLVE_SAFE_MODE || 'standard').toLowerCase()
  if (raw === 'strict' || raw === 'standard' || raw === 'unrestricted') return raw
  return 'standard'
}

export function getResolveApiPaths() {
  if (process.platform === 'darwin') {
    return {
      scriptApi: process.env.RESOLVE_SCRIPT_API || '/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting',
      scriptLib: process.env.RESOLVE_SCRIPT_LIB || '/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Libraries/Fusion/fusionscript.so',
      utilityScriptsDir: path.join(os.homedir(), 'Library', 'Application Support', 'Blackmagic Design', 'DaVinci Resolve', 'Fusion', 'Scripts', 'Utility'),
    }
  }
  if (process.platform === 'win32') {
    const programData = process.env.PROGRAMDATA || 'C:\\ProgramData'
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
    return {
      scriptApi: process.env.RESOLVE_SCRIPT_API || path.join(programData, 'Blackmagic Design', 'DaVinci Resolve', 'Support', 'Developer', 'Scripting'),
      scriptLib: process.env.RESOLVE_SCRIPT_LIB || 'C:\\Program Files\\Blackmagic Design\\DaVinci Resolve\\fusionscript.dll',
      utilityScriptsDir: path.join(appData, 'Blackmagic Design', 'DaVinci Resolve', 'Support', 'Fusion', 'Scripts', 'Utility'),
    }
  }
  return {
    scriptApi: process.env.RESOLVE_SCRIPT_API || '/opt/resolve/Developer/Scripting',
    scriptLib: process.env.RESOLVE_SCRIPT_LIB || '/opt/resolve/libs/Fusion/fusionscript.so',
    utilityScriptsDir: path.join(os.homedir(), '.local', 'share', 'DaVinciResolve', 'Fusion', 'Scripts', 'Utility'),
  }
}
