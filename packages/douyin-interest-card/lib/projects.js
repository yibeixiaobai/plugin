import { readdir, stat } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import { CREATOR_ENTRY_URL, DEFAULT_LIST_LIMIT, TIMEOUTS_MS } from './config.js'
import { resolveCliBinary, runCliJson, spawnCommand } from './cli.js'

const PROJECT_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/

export function formatProjectsMarkdown(projects, limit = DEFAULT_LIST_LIMIT) {
  const sliced = projects.slice(0, limit)
  return sliced.map((item, idx) => {
    const name = item?.name || item?.title || item?.id || `项目 ${idx + 1}`
    const url = item?.url || CREATOR_ENTRY_URL
    const updated = item?.updatedAtText || item?.updatedAt || ''
    const suffix = updated ? `（${updated}）` : ''
    return `${idx + 1}. [${name}](${url})${suffix}`
  }).join('\n')
}

export async function validatePullTargetDir(targetDir, cwd = process.cwd()) {
  if (!targetDir || typeof targetDir !== 'string' || !targetDir.trim()) {
    return { ok: false, code: 'INVALID_TARGET_DIR', message: 'targetDir is required.' }
  }
  const base = resolve(cwd)
  const resolved = isAbsolute(targetDir) ? resolve(targetDir) : resolve(base, targetDir)

  if (!isAbsolute(targetDir)) {
    const rel = relative(base, resolved)
    if (rel.startsWith('..') || isAbsolute(rel)) {
      return {
        ok: false,
        code: 'PATH_TRAVERSAL_BLOCKED',
        message: `Relative targetDir escapes workspace root: ${targetDir}`,
      }
    }
  }

  try {
    const info = await stat(resolved)
    if (!info.isDirectory()) {
      return {
        ok: false,
        code: 'TARGET_NOT_DIRECTORY',
        message: `Target path exists and is not a directory: ${resolved}`,
      }
    }
    const entries = await readdir(resolved)
    if (entries.length > 0) {
      return {
        ok: false,
        code: 'TARGET_DIR_NOT_EMPTY',
        message: `Target directory already exists and is not empty: ${resolved}. Choose a different directory name.`,
      }
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      return {
        ok: false,
        code: 'TARGET_DIR_ERROR',
        message: error?.message || String(error),
      }
    }
  }

  return { ok: true, resolved }
}

async function resolveCmd(options) {
  if (options.command) return options.command
  const cli = await resolveCliBinary(options.runner ?? spawnCommand)
  return cli.found ? cli.command : null
}

export async function listInterestCards(options = {}) {
  const runner = options.runner ?? spawnCommand
  const command = await resolveCmd(options)
  if (!command) {
    return {
      ok: false,
      error: {
        code: 'CLI_NOT_FOUND',
        message: 'interest-card-cli is not installed yet.',
        hint: 'Call install_interest_card_cli first.',
      },
    }
  }

  const args = ['list']
  if (options.keyword) args.push('--keyword', String(options.keyword))
  if (options.page !== undefined && options.page !== null) args.push('--page', String(options.page))
  args.push('--json')

  const res = await runCliJson(args, {
    runner,
    command,
    timeoutMs: options.timeoutMs ?? TIMEOUTS_MS.default,
  })
  if (!res.ok) return res

  const projects = Array.isArray(res.data?.projects) ? res.data.projects : []
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? Math.min(options.limit, 50) : DEFAULT_LIST_LIMIT
  const displayProjects = projects.slice(0, limit)
  const markdownList = displayProjects.length > 0 ? formatProjectsMarkdown(displayProjects, limit) : ''

  return {
    ok: true,
    data: {
      ...res.data,
      projects: displayProjects,
      totalReturned: projects.length,
      isEmpty: projects.length === 0,
      markdownList,
      creatorEntryUrl: CREATOR_ENTRY_URL,
      guidance: projects.length === 0
        ? 'No interest cards yet. Tell the user they can create one right here (do not send them to the web portal unless they explicitly ask).'
        : 'Present data.markdownList as normal Markdown in your reply (never inside a code block) and ask which card to collaborate on.',
    },
    meta: res.meta,
  }
}

export async function pullInterestCard(options = {}) {
  const id = String(options.id || '').trim()
  if (!PROJECT_ID_RE.test(id)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_PROJECT_ID',
        message: 'A valid project id is required.',
      },
    }
  }

  const dirCheck = await validatePullTargetDir(options.targetDir, options.cwd)
  if (!dirCheck.ok) {
    return { ok: false, error: { code: dirCheck.code, message: dirCheck.message } }
  }

  const runner = options.runner ?? spawnCommand
  const command = await resolveCmd(options)
  if (!command) {
    return {
      ok: false,
      error: { code: 'CLI_NOT_FOUND', message: 'interest-card-cli is not installed yet.' },
    }
  }

  return runCliJson(['pull', id, dirCheck.resolved, '--json'], {
    runner,
    command,
    cwd: options.cwd,
    timeoutMs: options.timeoutMs ?? TIMEOUTS_MS.pull,
  })
}

export async function createBlankInterestCard(options = {}) {
  if (options.confirmed !== true) {
    return {
      ok: false,
      error: {
        code: 'CONFIRMATION_REQUIRED',
        message: 'Set confirmed=true only after checking eligibility and confirming the card direction according to the official entrySkill.',
      },
    }
  }

  const runner = options.runner ?? spawnCommand
  const command = await resolveCmd(options)
  if (!command) {
    return {
      ok: false,
      error: { code: 'CLI_NOT_FOUND', message: 'interest-card-cli is not installed yet.' },
    }
  }

  return runCliJson(['create', '--blank', '--json'], {
    runner,
    command,
    timeoutMs: options.timeoutMs ?? TIMEOUTS_MS.default,
  })
}
