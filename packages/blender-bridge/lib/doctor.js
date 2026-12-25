import { access, readdir, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { ADDON_FILENAME, getBridgePaths, getSocketConfig } from './config.js'
import { BlenderSocketTransport } from './transport.js'

async function exists(p) {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

export async function findBlenderExecutable() {
  const candidates = []
  if (process.platform === 'darwin') {
    candidates.push('/Applications/Blender.app/Contents/MacOS/Blender')
  } else if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files'
    candidates.push(path.join(pf, 'Blender Foundation', 'Blender 4.3', 'blender.exe'))
    candidates.push(path.join(pf, 'Blender Foundation', 'Blender 4.2', 'blender.exe'))
    candidates.push(path.join(pf, 'Blender Foundation', 'Blender 4.1', 'blender.exe'))
    candidates.push(path.join(pf, 'Blender Foundation', 'Blender 4.0', 'blender.exe'))
  } else {
    candidates.push('/usr/bin/blender', '/usr/local/bin/blender')
  }
  for (const c of candidates) {
    if (await exists(c)) return c
  }
  return null
}

export function getBlenderConfigBaseDir() {
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Blender')
  }
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Blender Foundation', 'Blender')
  }
  return path.join(os.homedir(), '.config', 'blender')
}

export async function detectBlenderAddonTargets() {
  const base = getBlenderConfigBaseDir()
  const targets = []
  if (await exists(base)) {
    const entries = await readdir(base, { withFileTypes: true }).catch(() => [])
    const versions = entries
      .filter(e => e.isDirectory() && /^\d+\.\d+$/.test(e.name))
      .map(e => e.name)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    for (const ver of versions) {
      const addonsDir = path.join(base, ver, 'scripts', 'addons')
      const installed = await exists(path.join(addonsDir, ADDON_FILENAME))
      targets.push({ version: ver, addonsDir, installed })
    }
  }
  return targets
}

export async function runDoctor(options = {}) {
  const transport = options.transport ?? new BlenderSocketTransport()
  const socketCfg = getSocketConfig()
  const [executable, addonTargets, probe] = await Promise.all([
    findBlenderExecutable(),
    detectBlenderAddonTargets(),
    transport.probe(),
  ])
  const paths = getBridgePaths()
  const addonInstalled = addonTargets.some(t => t.installed)
  return {
    ok: probe.connected,
    platform: process.platform,
    blenderExecutable: executable,
    socket: socketCfg,
    connected: probe.connected,
    probe,
    addonInstalled,
    addonTargets,
    paths,
    hints: probe.connected
      ? []
      : [
          ...(addonInstalled ? [] : ['Run `blender-cli setup addon` to install the Blender Add-on.']),
          'Open Blender > Preferences > Add-ons, enable "Blender Bridge (MCP)", then click Start Server in the 3D Viewport N-panel.',
        ],
  }
}

export async function hasInstalledAddon() {
  const targets = await detectBlenderAddonTargets()
  if (targets.some(t => t.installed)) return true
  const fallback = path.join(getBlenderConfigBaseDir(), '4.2', 'scripts', 'addons', ADDON_FILENAME)
  try {
    await stat(fallback)
    return true
  } catch {
    return false
  }
}
