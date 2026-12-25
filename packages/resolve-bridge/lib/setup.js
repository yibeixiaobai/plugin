import { copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getResolveApiPaths, WORKER_SCRIPT_FILENAME } from './config.js'

const BUNDLED_WORKER = fileURLToPath(new URL(`../host/${WORKER_SCRIPT_FILENAME}`, import.meta.url))

export async function setupScript(options = {}) {
  const apiPaths = getResolveApiPaths()
  const targetDir = options.targetDir || apiPaths.utilityScriptsDir
  try {
    await mkdir(targetDir, { recursive: true })
    const dest = path.join(targetDir, WORKER_SCRIPT_FILENAME)
    await copyFile(BUNDLED_WORKER, dest)
    return {
      ok: true,
      target: dest,
      targetDir,
      note: 'In DaVinci Resolve, run Workspace > Scripts > Utility > resolve_bridge_worker to start the File IPC worker.',
    }
  } catch (error) {
    return {
      ok: false,
      targetDir,
      error: error?.message || String(error),
    }
  }
}
