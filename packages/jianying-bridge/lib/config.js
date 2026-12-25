import os from 'node:os'
import path from 'node:path'

export const WORKER_SCRIPT_FILENAME = 'jianying_draft_worker.py'

export function getBridgeHome() {
  return process.env.JIANYING_BRIDGE_HOME || path.join(os.homedir(), '.jianying-bridge')
}

export function getBridgePaths(home = getBridgeHome()) {
  const logsDir = path.join(home, 'logs')
  const backupsDir = path.join(home, 'backups')
  return {
    home,
    logsDir,
    backupsDir,
    auditLogFile: path.join(logsDir, 'audit.jsonl'),
  }
}

export function getFlavor() {
  const raw = String(process.env.JIANYING_FLAVOR || 'jianying').toLowerCase()
  return raw === 'capcut' ? 'capcut' : 'jianying'
}

export function getPythonCommand() {
  return process.env.JIANYING_PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
}

export function getSafeMode() {
  const raw = String(process.env.JIANYING_SAFE_MODE || 'standard').toLowerCase()
  if (raw === 'strict' || raw === 'standard' || raw === 'unrestricted') return raw
  return 'standard'
}

export function getCandidateDraftDirs(flavor = getFlavor()) {
  if (process.env.JIANYING_DRAFTS_DIR) {
    return [process.env.JIANYING_DRAFTS_DIR]
  }
  const home = os.homedir()
  if (process.platform === 'darwin') {
    const jianying = [
      path.join(home, 'Movies', 'JianyingPro', 'User Data', 'Projects', 'com.lveditor.draft'),
      path.join(home, 'Movies', 'Jianying', 'User Data', 'Projects', 'com.lveditor.draft'),
    ]
    const capcut = [
      path.join(home, 'Movies', 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft'),
    ]
    return flavor === 'capcut' ? [...capcut, ...jianying] : [...jianying, ...capcut]
  }
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
    const jianying = [path.join(localAppData, 'JianyingPro', 'User Data', 'Projects', 'com.lveditor.draft')]
    const capcut = [path.join(localAppData, 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft')]
    return flavor === 'capcut' ? [...capcut, ...jianying] : [...jianying, ...capcut]
  }
  return [path.join(home, '.jianying-drafts')]
}
