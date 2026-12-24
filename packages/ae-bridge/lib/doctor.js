import { readdir, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { CEP_EXTENSION_ID, getBridgePaths, getSafeMode, getTransportMode } from './config.js'
import { AdaptiveTransport } from './transport/index.js'

async function exists(targetPath) {
  try {
    await stat(targetPath)
    return true
  } catch {
    return false
  }
}

export async function detectAfterEffectsInstalls() {
  const platform = os.platform()
  const installs = []

  if (platform === 'darwin') {
    const appsDir = '/Applications'
    try {
      const entries = await readdir(appsDir, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        if (!entry.name.startsWith('Adobe After Effects')) continue
        const root = path.join(appsDir, entry.name)
        installs.push({
          name: entry.name,
          root,
          startupScriptsDir: path.join(root, 'Scripts', 'Startup'),
          scriptUIPanelsDir: path.join(root, 'Scripts', 'ScriptUI Panels'),
        })
      }
    } catch {
      // Ignore unreadable /Applications
    }
  } else if (platform === 'win32') {
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files'
    const adobeDir = path.join(programFiles, 'Adobe')
    try {
      const entries = await readdir(adobeDir, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        if (!entry.name.startsWith('Adobe After Effects')) continue
        const root = path.join(adobeDir, entry.name)
        installs.push({
          name: entry.name,
          root,
          startupScriptsDir: path.join(root, 'Support Files', 'Scripts', 'Startup'),
          scriptUIPanelsDir: path.join(root, 'Support Files', 'Scripts', 'ScriptUI Panels'),
        })
      }
    } catch {
      // Ignore unreadable Program Files
    }
  }

  return installs.sort((a, b) => b.name.localeCompare(a.name))
}

export function getCepExtensionsDir() {
  const platform = os.platform()
  if (platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Adobe', 'CEP', 'extensions')
  }
  if (platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
    return path.join(appData, 'Adobe', 'CEP', 'extensions')
  }
  return path.join(os.homedir(), '.adobe', 'CEP', 'extensions')
}

export async function runDoctor(options = {}) {
  const paths = options.paths ?? getBridgePaths()
  const transport = options.transport ?? new AdaptiveTransport({ paths })
  const installs = await detectAfterEffectsInstalls()
  const probe = await transport.probe()
  const cepTarget = path.join(getCepExtensionsDir(), CEP_EXTENSION_ID)
  const cepInstalled = await exists(cepTarget)
  const ipcExists = await exists(paths.ipcDir)

  let pendingRequests = 0
  if (await exists(paths.requestsDir)) {
    const reqEntries = await readdir(paths.requestsDir).catch(() => [])
    pendingRequests = reqEntries.filter(f => f.startsWith('req_') && f.endsWith('.json')).length
  }

  const recommendations = []
  if (installs.length === 0) {
    recommendations.push('No Adobe After Effects installation detected in standard paths.')
  }
  if (!probe.active) {
    recommendations.push('Run `ae-cli setup jsx` to install the File IPC worker script, then start After Effects.')
    recommendations.push('In AE, enable Preferences > Scripting & Expressions > "Allow Scripts to Write Files and Access Network".')
  }
  if (!cepInstalled) {
    recommendations.push('(Optional) Run `ae-cli setup cep` to install the low-latency CEP HTTP panel.')
  }

  return {
    platform: os.platform(),
    nodeVersion: process.version,
    bridgeHome: paths.home,
    transportMode: getTransportMode(),
    safeMode: getSafeMode(),
    activeTransport: probe.active,
    afterEffectsInstalls: installs,
    ipc: {
      dir: paths.ipcDir,
      exists: ipcExists,
      pendingRequests,
      health: probe.ipc,
    },
    cep: {
      extensionsDir: getCepExtensionsDir(),
      targetDir: cepTarget,
      installed: cepInstalled,
      health: probe.cep,
    },
    recommendations,
  }
}

export function formatDoctorReport(report) {
  const lines = []
  lines.push(`AE Bridge Doctor (${report.platform}, Node ${report.nodeVersion})`)
  lines.push(`Bridge Home: ${report.bridgeHome}`)
  lines.push(`Mode: transport=${report.transportMode}, safeMode=${report.safeMode}`)
  lines.push('')
  lines.push(`${report.afterEffectsInstalls.length > 0 ? '✅' : '⚠️'} After Effects installs: ${report.afterEffectsInstalls.length > 0 ? report.afterEffectsInstalls.map(i => i.name).join(', ') : 'None found'}`)
  lines.push(`${report.activeTransport ? '✅' : '⚠️'} Active transport: ${report.activeTransport || 'offline'}`)
  lines.push(`${report.ipc.health?.ok ? '✅' : '⚠️'} File IPC worker: ${report.ipc.health?.ok ? 'alive' : 'not detected'} (pending requests: ${report.ipc.pendingRequests})`)
  lines.push(`${report.cep.installed ? '✅' : 'ℹ️'} Optional CEP panel: ${report.cep.installed ? 'installed' : 'not installed'} (${report.cep.health?.ok ? 'online' : 'offline'})`)
  if (report.recommendations.length > 0) {
    lines.push('')
    lines.push('Next steps:')
    for (const item of report.recommendations) {
      lines.push(`  - ${item}`)
    }
  }
  return lines.join('\n')
}
