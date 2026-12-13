import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PROVIDER_NAME = 'cloudflare'
const BUNDLED_SKILL_RANK = 600
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const INVOCATION = Object.freeze({ modelInvocable: true, userInvocable: true })
const SKILLS_ROOT = fileURLToPath(new URL('../skills/', import.meta.url))

/**
 * Strip YAML frontmatter and extract `name` and `description`.
 * @param {string} raw
 * @returns {{ name?: string; description?: string; body: string }}
 */
function parseSkillMarkdown(raw) {
  const normalized = raw.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    return { body: normalized }
  }
  const endIdx = normalized.indexOf('\n---\n', 4)
  if (endIdx === -1) {
    return { body: normalized }
  }
  const frontmatter = normalized.slice(4, endIdx)
  const body = normalized.slice(endIdx + 5).replace(/^\n+/, '')

  const meta = {}
  const lines = frontmatter.split('\n')
  let currentKey = null
  let blockMode = null
  let blockLines = []

  const flushBlock = () => {
    if (!currentKey) return
    const joined = blockMode === '>'
      ? blockLines.map(l => l.trim()).filter(Boolean).join(' ')
      : blockLines.join('\n').trim()
    meta[currentKey] = joined
    currentKey = null
    blockMode = null
    blockLines = []
  }

  for (const line of lines) {
    if (currentKey && (line.startsWith('  ') || line.startsWith('\t') || line.trim() === '')) {
      blockLines.push(line.replace(/^[ \t]{2}/, ''))
      continue
    }
    flushBlock()
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!match) continue
    const [, key, rawVal] = match
    const val = rawVal.trim()
    if (val === '|' || val === '>') {
      currentKey = key
      blockMode = val
      blockLines = []
    } else if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2)
      || (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      meta[key] = val.slice(1, -1)
    } else if (val === '') {
      currentKey = key
      blockMode = '>'
      blockLines = []
    } else {
      meta[key] = val
    }
  }
  flushBlock()

  return {
    name: typeof meta.name === 'string' ? meta.name.trim() : undefined,
    description: typeof meta.description === 'string' ? meta.description.trim() : undefined,
    body,
  }
}

/**
 * Load all skill candidates from `../skills/<dir>/SKILL.md`.
 */
async function loadCandidates() {
  const entries = await readdir(SKILLS_ROOT, { withFileTypes: true })
  const candidates = []
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const skillDir = join(SKILLS_ROOT, entry.name)
    const skillFile = join(skillDir, 'SKILL.md')
    let raw
    try {
      raw = await readFile(skillFile, 'utf8')
    } catch (error) {
      if (error && error.code === 'ENOENT') continue
      throw error
    }
    const parsed = parseSkillMarkdown(raw)
    const skillName = parsed.name || entry.name
    if (!SKILL_NAME_RE.test(skillName) || !parsed.description) continue
    candidates.push({
      path: skillFile,
      name: skillName,
      description: parsed.description,
      invocation: INVOCATION,
      provider: PROVIDER_NAME,
      source: 'bundled',
      resourceBase: { kind: 'directory', path: skillDir },
      rank: BUNDLED_SKILL_RANK,
      locator: skillFile,
    })
  }
  return candidates.sort((a, b) => a.name.localeCompare(b.name))
}

const provider = {
  name: PROVIDER_NAME,
  list: () => loadCandidates(),
  async get(candidate) {
    const raw = await readFile(String(candidate.locator), 'utf8')
    const parsed = parseSkillMarkdown(raw)
    return {
      path: candidate.path,
      name: candidate.name,
      description: candidate.description,
      invocation: candidate.invocation,
      provider: candidate.provider,
      source: candidate.source,
      resourceBase: candidate.resourceBase,
      content: parsed.body,
    }
  },
}

/** Cordis plugin name. */
export const name = 'cloudflare-skills'

/** Service required by this skill provider. */
export const inject = ['skills']

/**
 * Register the Cloudflare skill provider on `ctx.skills`.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.skills.registerProvider(() => provider)
}
