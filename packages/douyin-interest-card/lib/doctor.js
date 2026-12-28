import { access } from 'node:fs/promises'
import { DEFAULT_ENTRY_SKILL_PATH, getNodeVersionInfo, resolveChannel } from './config.js'
import { resolveCliBinary, runCliJson, spawnCommand } from './cli.js'
import { readAccountProfile } from './auth.js'

async function fileExists(targetPath) {
  try {
    await access(targetPath)
    return true
  } catch {
    return false
  }
}

export async function runDoctor(options = {}) {
  const runner = options.runner ?? spawnCommand
  const node = getNodeVersionInfo()
  const cli = node.ok ? await resolveCliBinary(runner) : { found: false, command: null, version: null, source: null }
  const entrySkillPath = options.entrySkillPath || DEFAULT_ENTRY_SKILL_PATH
  const entrySkillExists = await fileExists(entrySkillPath)

  let authStatus = 'unknown'
  if (cli.found && options.checkAuth !== false) {
    // Non-destructive status check: only list (never triggers browser login).
    const probe = await runCliJson(['list', '--json'], {
      runner,
      command: cli.command,
      timeoutMs: 12_000,
    })
    if (probe.ok) {
      authStatus = 'authorized'
    } else if (/auth|login|unauthorized|token|credential/i.test(`${probe.error?.code || ''} ${probe.error?.message || ''}`)) {
      authStatus = 'unauthorized'
    } else {
      authStatus = 'unknown'
    }
  }

  const account = authStatus === 'authorized'
    ? await readAccountProfile({ configPath: options.configPath })
    : null

  const hints = []
  if (!node.ok) hints.push(`Upgrade Node.js to ${node.required} (current: ${node.version}).`)
  if (!cli.found) hints.push('Run install_interest_card_cli to install @open-dy/interest-card-cli from https://registry.npmjs.org/.')
  if (cli.found && authStatus === 'unauthorized') hints.push('Run start_interest_card_login to authorize in Douyin Creator Center.')
  if (cli.found && !entrySkillExists) hints.push('Entry skill not found at default path; rerun install_interest_card_cli or pass data.entrySkill from installation output.')

  return {
    ok: node.ok && cli.found && authStatus === 'authorized',
    node,
    channel: resolveChannel(options.channel),
    cli: {
      installed: cli.found,
      command: cli.command,
      version: cli.version,
      source: cli.source,
    },
    entrySkill: {
      path: entrySkillPath,
      exists: entrySkillExists,
    },
    authStatus,
    account,
    hints,
  }
}
