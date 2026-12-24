import { cp, mkdir, rm } from 'node:fs/promises'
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

export async function setupJsx(options = {}) {
  const paths = options.paths ?? getBridgePaths()
  await mkdir(paths.requestsDir, { recursive: true })
  await mkdir(paths.responsesDir, { recursive: true })
  await mkdir(paths.backupsDir, { recursive: true })
  await mkdir(paths.logsDir, { recursive: true })

  const installs = options.installs ?? await detectAfterEffectsInstalls()
  if (installs.length === 0) {
    return {
      ok: false,
      message: 'No Adobe After Effects installation found. Copy jsx/*.jsx manually into your AE Scripts folder.',
      copied: [],
      sourceDir: JSX_DIR,
    }
  }

  const target = options.targetRoot
    ? installs.find(i => i.root === options.targetRoot) || installs[0]
    : installs[0]

  const copied = []
  await mkdir(target.startupScriptsDir, { recursive: true })
  await mkdir(target.scriptUIPanelsDir, { recursive: true })

  const coreStartupDst = path.join(target.startupScriptsDir, 'ae-bridge-core.jsx')
  const startupDst = path.join(target.startupScriptsDir, 'ae-bridge-startup.jsx')
  const panelDst = path.join(target.scriptUIPanelsDir, 'AE Bridge.jsx')

  await cp(path.join(JSX_DIR, 'ae-bridge-core.jsx'), coreStartupDst)
  await cp(path.join(JSX_DIR, 'ae-bridge-startup.jsx'), startupDst)
  await cp(path.join(JSX_DIR, 'ae-bridge-panel.jsx'), panelDst)
  copied.push(coreStartupDst, startupDst, panelDst)

  return {
    ok: true,
    target: target.name,
    copied,
    note: 'Restart After Effects and ensure Preferences > Scripting & Expressions > "Allow Scripts to Write Files and Access Network" is enabled.',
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

  const installs = await detectAfterEffectsInstalls()
  for (const inst of installs) {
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
