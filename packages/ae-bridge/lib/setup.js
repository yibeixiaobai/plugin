import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { CEP_EXTENSION_ID, getBridgePaths } from './config.js'
import { detectAfterEffectsInstalls, getCepExtensionsDir } from './doctor.js'

const execFileAsync = promisify(execFile)
const PACKAGE_ROOT = fileURLToPath(new URL('../', import.meta.url))
const JSX_DIR = path.join(PACKAGE_ROOT, 'jsx')
const CEP_DIR = path.join(PACKAGE_ROOT, 'cep')

export async function detectUserAeScriptTargets() {
  const platform = os.platform()
  let prefsBase
  if (platform === 'darwin') {
    prefsBase = path.join(os.homedir(), 'Library', 'Preferences', 'Adobe', 'After Effects')
  } else if (platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
    prefsBase = path.join(appData, 'Adobe', 'After Effects')
  } else {
    return []
  }

  try {
    const entries = await readdir(prefsBase, { withFileTypes: true })
    const targets = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      if (!/^\d+(\.\d+)?$/.test(entry.name)) continue
      const root = path.join(prefsBase, entry.name)
      targets.push({
        name: `After Effects ${entry.name} (User)`,
        version: entry.name,
        scope: 'user',
        root,
        startupScriptsDir: path.join(root, 'Scripts', 'Startup'),
        scriptUIPanelsDir: path.join(root, 'Scripts', 'ScriptUI Panels'),
      })
    }
    return targets.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))
  } catch {
    return []
  }
}

async function copyJsxIntoTarget(target) {
  await mkdir(target.startupScriptsDir, { recursive: true })
  await mkdir(target.scriptUIPanelsDir, { recursive: true })

  const coreStartupDst = path.join(target.startupScriptsDir, 'ae-bridge-core.jsx')
  const startupDst = path.join(target.startupScriptsDir, 'ae-bridge-startup.jsx')
  const panelDst = path.join(target.scriptUIPanelsDir, 'AE Bridge.jsx')

  await cp(path.join(JSX_DIR, 'ae-bridge-core.jsx'), coreStartupDst)
  await cp(path.join(JSX_DIR, 'ae-bridge-startup.jsx'), startupDst)
  await cp(path.join(JSX_DIR, 'ae-bridge-panel.jsx'), panelDst)

  return [coreStartupDst, startupDst, panelDst]
}

export async function setupJsx(options = {}) {
  const paths = options.paths ?? getBridgePaths()
  await mkdir(paths.requestsDir, { recursive: true })
  await mkdir(paths.responsesDir, { recursive: true })
  await mkdir(paths.backupsDir, { recursive: true })
  await mkdir(paths.logsDir, { recursive: true })

  const userTargets = await detectUserAeScriptTargets()
  const systemInstalls = options.installs ?? await detectAfterEffectsInstalls()

  // Prefer user-writable AE preferences Scripts folder to avoid EACCES/sudo on macOS/Windows
  if (options.scope !== 'system' && userTargets.length > 0) {
    const target = userTargets[0]
    try {
      const copied = await copyJsxIntoTarget(target)
      return {
        ok: true,
        scope: 'user',
        target: target.name,
        copied,
        note: 'Installed into user-writable AE Scripts folder (no admin needed). Restart After Effects and enable Preferences > Scripting & Expressions > "Allow Scripts to Write Files and Access Network".',
      }
    } catch (error) {
      return {
        ok: false,
        scope: 'user',
        target: target.name,
        error: error?.message || String(error),
        copied: [],
      }
    }
  }

  if (systemInstalls.length === 0) {
    return {
      ok: false,
      message: 'No Adobe After Effects installation found. Copy jsx/*.jsx manually into your AE Scripts folder.',
      copied: [],
      sourceDir: JSX_DIR,
    }
  }

  const target = options.targetRoot
    ? systemInstalls.find(i => i.root === options.targetRoot) || systemInstalls[0]
    : systemInstalls[0]

  try {
    const copied = await copyJsxIntoTarget(target)
    return {
      ok: true,
      scope: 'system',
      target: target.name,
      copied,
      note: 'Restart After Effects and ensure Preferences > Scripting & Expressions > "Allow Scripts to Write Files and Access Network" is enabled.',
    }
  } catch (error) {
    const isPerm = error?.code === 'EACCES' || error?.code === 'EPERM'
    return {
      ok: false,
      scope: 'system',
      target: target.name,
      error: error?.message || String(error),
      copied: [],
      ...(isPerm ? {
        hint: `Permission denied writing to "${target.startupScriptsDir}". Re-run with sudo or launch AE once to create the user-writable Preferences folder.`,
      } : {}),
    }
  }
}

export async function enablePlayerDebugMode() {
  const platform = os.platform()
  const versions = ['9', '10', '11', '12']
  const results = []

  if (platform === 'darwin') {
    for (const v of versions) {
      try {
        await execFileAsync('defaults', ['write', `com.adobe.CSXS.${v}`, 'PlayerDebugMode', '1'])
        results.push({ version: `CSXS.${v}`, ok: true })
      } catch (error) {
        results.push({ version: `CSXS.${v}`, ok: false, error: error.message })
      }
    }
  } else if (platform === 'win32') {
    for (const v of versions) {
      try {
        await execFileAsync('reg', [
          'add',
          `HKCU\\Software\\Adobe\\CSXS.${v}`,
          '/v', 'PlayerDebugMode',
          '/t', 'REG_SZ',
          '/d', '1',
          '/f',
        ])
        results.push({ version: `CSXS.${v}`, ok: true })
      } catch (error) {
        results.push({ version: `CSXS.${v}`, ok: false, error: error.message })
      }
    }
  }
  return results
}

export async function setupCep(options = {}) {
  const extensionsDir = options.extensionsDir ?? getCepExtensionsDir()
  const targetDir = path.join(extensionsDir, CEP_EXTENSION_ID)
  await mkdir(extensionsDir, { recursive: true })
  await rm(targetDir, { recursive: true, force: true })
  await cp(CEP_DIR, targetDir, { recursive: true })

  let debugMode = []
  if (options.enableDebug !== false) {
    debugMode = await enablePlayerDebugMode()
  }

  return {
    ok: true,
    targetDir,
    debugMode,
    note: 'Restart After Effects, then open Window > Extensions > AE Bridge.',
  }
}

export async function uninstallBridge(options = {}) {
  const extensionsDir = options.extensionsDir ?? getCepExtensionsDir()
  const cepTarget = path.join(extensionsDir, CEP_EXTENSION_ID)
  const removed = []

  await rm(cepTarget, { recursive: true, force: true })
  removed.push(cepTarget)

  const userTargets = await detectUserAeScriptTargets()
  const systemInstalls = await detectAfterEffectsInstalls()
  for (const inst of [...userTargets, ...systemInstalls]) {
    for (const file of [
      path.join(inst.startupScriptsDir, 'ae-bridge-core.jsx'),
      path.join(inst.startupScriptsDir, 'ae-bridge-startup.jsx'),
      path.join(inst.scriptUIPanelsDir, 'AE Bridge.jsx'),
    ]) {
      await rm(file, { force: true }).catch(() => {})
      removed.push(file)
    }
  }

  return { ok: true, removed }
}
