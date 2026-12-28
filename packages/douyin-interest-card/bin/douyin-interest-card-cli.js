#!/usr/bin/env node
import { startMcpStdioServer } from '../lib/mcp-server.js'
import { executeTool, listTools } from '../lib/tools.js'

function parseArgs(argv) {
  const positionals = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=')
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx)
        const val = token.slice(eqIdx + 1)
        try {
          flags[key] = JSON.parse(val)
        } catch {
          flags[key] = val
        }
        continue
      }
      const key = token.slice(2)
      const next = argv[i + 1]
      if (next !== undefined && !next.startsWith('--')) {
        try {
          flags[key] = JSON.parse(next)
        } catch {
          flags[key] = next
        }
        i++
      } else {
        flags[key] = true
      }
    } else {
      positionals.push(token)
    }
  }
  return { positionals, flags }
}

function printJson(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n')
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2))
  const [cmd, sub] = positionals

  if (!cmd || cmd === 'help' || flags.help) {
    printJson({
      name: '@winkoo-market/douyin-interest-card',
      commands: [
        'mcp',
        'doctor [--checkAuth false]',
        'install [--channel doc]',
        'login [--mode link|qr]',
        'poll-login',
        'logout [--remote true]',
        'read-skill [--entrySkillPath <abs_path>]',
        'list [--keyword <text>] [--page <n>] [--limit 10]',
        'pull --id <id> --targetDir <dir>',
        'create --confirmed true',
        'tools [--group <group>]',
        'call <tool_name> [--key value]',
      ],
    })
    return
  }

  if (cmd === 'mcp') {
    startMcpStdioServer()
    return
  }

  if (cmd === 'tools') {
    printJson({
      tools: listTools(flags.group).map(t => ({
        name: t.name,
        group: t.group,
        description: t.description,
      })),
    })
    return
  }

  if (cmd === 'doctor') {
    const res = await executeTool('check_interest_card_env', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'install') {
    const res = await executeTool('install_interest_card_cli', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'login') {
    const res = await executeTool('start_interest_card_login', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'poll-login') {
    const res = await executeTool('poll_interest_card_login', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'logout') {
    const res = await executeTool('logout_interest_card', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'read-skill') {
    const res = await executeTool('read_entry_skill', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'list') {
    const res = await executeTool('list_interest_cards', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'pull') {
    const res = await executeTool('pull_interest_card', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'create') {
    const res = await executeTool('create_blank_interest_card', flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'call' && sub) {
    const res = await executeTool(sub, flags)
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  throw new Error(`Unknown command: ${positionals.join(' ')}`)
}

main().catch((error) => {
  printJson({
    ok: false,
    error: {
      code: error?.code || 'ERROR',
      message: String(error?.message || error),
    },
  })
  process.exitCode = 1
})
