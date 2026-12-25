import { copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ADDON_FILENAME } from './config.js'
import { detectBlenderAddonTargets, getBlenderConfigBaseDir } from './doctor.js'

const BUNDLED_ADDON = fileURLToPath(new URL(`../host/${ADDON_FILENAME}`, import.meta.url))

export async function setupAddon(options = {}) {
  const targets = await detectBlenderAddonTargets()
  const targetDir = options.targetDir
    || targets[0]?.addonsDir
    || path.join(getBlenderConfigBaseDir(), '4.2', 'scripts', 'addons')

  try {
    await mkdir(targetDir, { recursive: true })
    const dest = path.join(targetDir, ADDON_FILENAME)
    await copyFile(BUNDLED_ADDON, dest)
    return {
      ok: true,
      target: dest,
      targetDir,
      version: targets[0]?.version || 'default',
      note: 'Open Blender > Preferences > Add-ons and enable "Blender Bridge (MCP)".',
    }
  } catch (error) {
    return {
      ok: false,
      targetDir,
      error: error?.message || String(error),
    }
  }
}
