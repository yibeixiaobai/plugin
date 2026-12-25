import { access } from 'node:fs/promises'
import path from 'node:path'
import { getBridgePaths, getPythonCommand, getResolveApiPaths, WORKER_SCRIPT_FILENAME } from './config.js'
import { AdaptiveResolveTransport } from './transport.js'

async function exists(p) {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

export async function runDoctor(options = {}) {
  const apiPaths = getResolveApiPaths()
  const transport = options.transport ?? new AdaptiveResolveTransport()
  const [scriptApiExists, scriptLibExists, workerInstalled, probe] = await Promise.all([
    exists(apiPaths.scriptApi),
    exists(apiPaths.scriptLib),
    exists(path.join(apiPaths.utilityScriptsDir, WORKER_SCRIPT_FILENAME)),
    transport.probe(),
  ])

  return {
    ok: Boolean(probe.active),
    platform: process.platform,
    python: getPythonCommand(),
    apiPaths,
    scriptApiExists,
    scriptLibExists,
    workerInstalled,
    activeTransport: probe.active,
    probe,
    paths: getBridgePaths(),
    hints: probe.active
      ? []
      : [
          'For DaVinci Resolve Studio: Preferences > System > General > External scripting using: Local.',
          ...(workerInstalled ? [] : ['Run `resolve-cli setup script` to install the Fusion Utility File IPC worker script.']),
          'Inside Resolve, run Workspace > Scripts > Utility > resolve_bridge_worker if using File IPC mode.',
        ],
  }
}

export async function hasInstalledWorker() {
  const apiPaths = getResolveApiPaths()
  return exists(path.join(apiPaths.utilityScriptsDir, WORKER_SCRIPT_FILENAME))
}
