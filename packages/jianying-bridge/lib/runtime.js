import { spawn } from 'node:child_process'
import { access, cp, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getBridgePaths, getCandidateDraftDirs, getFlavor, getPythonCommand, WORKER_SCRIPT_FILENAME } from './config.js'
import { BridgeError, ERROR_CODES } from './protocol.js'

const WORKER_PATH = fileURLToPath(new URL(`../host/${WORKER_SCRIPT_FILENAME}`, import.meta.url))

async function exists(p) {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

export async function resolveDraftsDir(override) {
  if (override) return override
  const candidates = getCandidateDraftDirs()
  for (const dir of candidates) {
    if (await exists(dir)) return dir
  }
  return candidates[0]
}

export async function listDrafts(draftsDir) {
  const dir = await resolveDraftsDir(draftsDir)
  if (!(await exists(dir))) return { draftsDir: dir, exists: false, drafts: [] }
  const entries = await readdir(dir, { withFileTypes: true })
  const drafts = []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const draftPath = path.join(dir, entry.name)
    const contentFile = (await exists(path.join(draftPath, 'draft_content.json')))
      ? path.join(draftPath, 'draft_content.json')
      : (await exists(path.join(draftPath, 'draft_info.json')))
          ? path.join(draftPath, 'draft_info.json')
          : null
    const st = await stat(draftPath).catch(() => null)
    drafts.push({
      name: entry.name,
      path: draftPath,
      hasContentJson: Boolean(contentFile),
      contentFile,
      mtime: st?.mtime?.toISOString() || null,
    })
  }
  drafts.sort((a, b) => String(b.mtime || '').localeCompare(String(a.mtime || '')))
  return { draftsDir: dir, exists: true, drafts }
}

export async function readDraftSummary(draftName, draftsDir) {
  const dir = await resolveDraftsDir(draftsDir)
  const draftPath = path.isAbsolute(draftName) ? draftName : path.join(dir, draftName)
  if (!(await exists(draftPath))) {
    throw new BridgeError(ERROR_CODES.DRAFT_NOT_FOUND, `Draft not found: ${draftPath}`)
  }
  const contentPath = (await exists(path.join(draftPath, 'draft_content.json')))
    ? path.join(draftPath, 'draft_content.json')
    : path.join(draftPath, 'draft_info.json')

  const raw = await readFile(contentPath, 'utf8')
  let json
  try {
    json = JSON.parse(raw)
  } catch {
    return {
      name: path.basename(draftPath),
      path: draftPath,
      contentFile: contentPath,
      encryptedOrInvalidJson: true,
      note: 'Draft file is not plain JSON (newer Jianying versions may encrypt draft_content.json).',
    }
  }

  const tracks = Array.isArray(json.tracks) ? json.tracks : []
  return {
    name: path.basename(draftPath),
    path: draftPath,
    contentFile: contentPath,
    durationUs: json.duration ?? null,
    fps: json.fps ?? null,
    canvas: json.canvas_config || null,
    trackCount: tracks.length,
    tracks: tracks.map(t => ({
      type: t.type,
      segmentCount: Array.isArray(t.segments) ? t.segments.length : 0,
    })),
    materialCounts: {
      videos: json.materials?.videos?.length ?? 0,
      audios: json.materials?.audios?.length ?? 0,
      texts: json.materials?.texts?.length ?? 0,
    },
  }
}

export async function backupDraft(draftName, draftsDir, paths = getBridgePaths()) {
  const dir = await resolveDraftsDir(draftsDir)
  const draftPath = path.isAbsolute(draftName) ? draftName : path.join(dir, draftName)
  if (!(await exists(draftPath))) {
    throw new BridgeError(ERROR_CODES.DRAFT_NOT_FOUND, `Draft not found: ${draftPath}`)
  }
  const safeName = path.basename(draftPath).replace(/[^a-zA-Z0-9._-]+/g, '_')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(paths.backupsDir, `${safeName}_${stamp}`)
  await mkdir(paths.backupsDir, { recursive: true })
  await cp(draftPath, backupPath, { recursive: true })
  return { source: draftPath, backupPath }
}

export async function cloneTemplateDraft({ templateName, newName, draftsDir, replacements = {} }) {
  const dir = await resolveDraftsDir(draftsDir)
  const srcPath = path.isAbsolute(templateName) ? templateName : path.join(dir, templateName)
  if (!(await exists(srcPath))) {
    throw new BridgeError(ERROR_CODES.DRAFT_NOT_FOUND, `Template draft not found: ${srcPath}`)
  }
  const destPath = path.isAbsolute(newName) ? newName : path.join(dir, newName)
  await cp(srcPath, destPath, { recursive: true })

  const contentPath = (await exists(path.join(destPath, 'draft_content.json')))
    ? path.join(destPath, 'draft_content.json')
    : path.join(destPath, 'draft_info.json')

  let replacedCount = 0
  if (Object.keys(replacements).length > 0 && (await exists(contentPath))) {
    let text = await readFile(contentPath, 'utf8')
    for (const [from, to] of Object.entries(replacements)) {
      if (text.includes(from)) {
        text = text.split(from).join(String(to))
        replacedCount++
      }
    }
    await writeFile(contentPath, text, 'utf8')
  }

  return { template: srcPath, created: destPath, replacedKeys: replacedCount }
}

export function runPythonWorker(command, params = {}, options = {}) {
  const python = options.python ?? getPythonCommand()
  const flavor = options.flavor ?? getFlavor()
  const timeoutMs = options.timeoutMs ?? 60_000

  return new Promise((resolve, reject) => {
    const child = spawn(python, [WORKER_PATH], {
      env: { ...process.env, JIANYING_FLAVOR: flavor },
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    let stderr = ''
    let done = false

    const timer = setTimeout(() => {
      if (done) return
      done = true
      child.kill('SIGTERM')
      reject(new BridgeError(ERROR_CODES.PYTHON_ERROR, `Jianying Python worker timed out after ${timeoutMs}ms`))
    }, timeoutMs)

    child.stdout.on('data', d => { stdout += d.toString('utf8') })
    child.stderr.on('data', d => { stderr += d.toString('utf8') })
    child.on('error', (cause) => {
      if (done) return
      done = true
      clearTimeout(timer)
      reject(new BridgeError(ERROR_CODES.PYTHON_ERROR, `Failed to spawn Python (${python}): ${cause.message}`, { cause }))
    })
    child.on('close', () => {
      if (done) return
      done = true
      clearTimeout(timer)
      const text = stdout.trim()
      if (!text) {
        reject(new BridgeError(ERROR_CODES.PYTHON_ERROR, stderr.trim() || 'Empty response from Jianying worker'))
        return
      }
      try {
        const parsed = JSON.parse(text)
        if (!parsed.ok) {
          reject(new BridgeError(parsed.code || ERROR_CODES.PYTHON_ERROR, parsed.error || 'Jianying worker error', { details: parsed }))
          return
        }
        resolve(parsed.result)
      } catch (cause) {
        reject(new BridgeError(ERROR_CODES.PYTHON_ERROR, `Invalid JSON from Jianying worker: ${text.slice(0, 300)}`, { cause }))
      }
    })

    child.stdin.write(JSON.stringify({ command, params }))
    child.stdin.end()
  })
}
