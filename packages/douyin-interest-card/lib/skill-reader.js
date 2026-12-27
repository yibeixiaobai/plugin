import { readFile, realpath } from 'node:fs/promises'
import { basename, relative, resolve, isAbsolute } from 'node:path'
import { DEFAULT_ENTRY_SKILL_DIR, DEFAULT_ENTRY_SKILL_PATH } from './config.js'

const MAX_SKILL_BYTES = 256 * 1024

export async function readEntrySkill(options = {}) {
  const requestedPath = options.entrySkillPath ? String(options.entrySkillPath).trim() : DEFAULT_ENTRY_SKILL_PATH
  const allowedRoots = Array.isArray(options.allowedRoots) && options.allowedRoots.length > 0
    ? options.allowedRoots
    : [DEFAULT_ENTRY_SKILL_DIR]

  if (basename(requestedPath) !== 'SKILL.md') {
    return {
      ok: false,
      error: {
        code: 'INVALID_SKILL_PATH',
        message: 'entrySkillPath must point to a SKILL.md file.',
      },
    }
  }

  let realTarget
  try {
    realTarget = await realpath(resolve(requestedPath))
  } catch (error) {
    return {
      ok: false,
      error: {
        code: error?.code === 'ENOENT' ? 'SKILL_NOT_FOUND' : 'SKILL_READ_ERROR',
        message: `Unable to resolve entry skill at ${requestedPath}: ${error?.message || String(error)}`,
      },
    }
  }

  let allowed = false
  for (const root of allowedRoots) {
    try {
      const realRoot = await realpath(resolve(root))
      const rel = relative(realRoot, realTarget)
      if (!rel.startsWith('..') && !isAbsolute(rel)) {
        allowed = true
        break
      }
    } catch {
      // Ignore missing allowed root
    }
  }

  if (!allowed) {
    return {
      ok: false,
      error: {
        code: 'SKILL_PATH_FORBIDDEN',
        message: `Refusing to read skill outside allowed skills directory: ${realTarget}`,
      },
    }
  }

  try {
    const raw = await readFile(realTarget, 'utf8')
    const truncated = Buffer.byteLength(raw, 'utf8') > MAX_SKILL_BYTES
    const content = truncated ? raw.slice(0, MAX_SKILL_BYTES) : raw
    return {
      ok: true,
      data: {
        path: realTarget,
        truncated,
        content,
      },
    }
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'SKILL_READ_ERROR',
        message: error?.message || String(error),
      },
    }
  }
}
