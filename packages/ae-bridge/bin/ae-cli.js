#!/usr/bin/env node
import { executeTool, listTools, TOOL_GROUPS } from '../lib/tools/index.js'
import { AdaptiveTransport } from '../lib/transport/index.js'
import { SafetyGuard } from '../lib/safety.js'
import { startMcpStdioServer } from '../lib/mcp-server.js'
import { formatDoctorReport, runDoctor } from '../lib/doctor.js'
import { setupCep, setupJsx, uninstallBridge } from '../lib/setup.js'

function parseFlags(argv) {
  const flags = {}
  const positionals = []
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--') {
      positionals.push(...argv.slice(i + 1))
      break
    }
    if (token.startsWith('--')) {
      const eq = token.indexOf('=')
      let key
      let rawVal
      if (eq !== -1) {
        key = token.slice(2, eq)
        rawVal = token.slice(eq + 1)
      } else {
        key = token.slice(2)
        const next = argv[i + 1]
        if (next !== undefined && !next.startsWith('--')) {
          rawVal = next
          i += 1
        } else {
          rawVal = 'true'
        }
      }
      flags[key] = parseValue(rawVal)
    } else {
      positionals.push(token)
    }
  }
  return { flags, positionals }
}

function parseValue(val) {
  if (val === 'true') return true
  if (val === 'false') return false
  if (val === 'null') return null
  if (/^-?\d+(\.\d+)?$/.test(val)) return Number(val)
  if ((val.startsWith('[') && val.endsWith(']')) || (val.startsWith('{') && val.endsWith('}'))) {
    try {
      return JSON.parse(val)
    } catch {
      return val
    }
  }
  return val
}

function toSnake(str) {
  return String(str).replace(/-/g, '_')
}

function printHelp() {
  const groups = Object.keys(TOOL_GROUPS).join(', ')
  process.stdout.write(`ae-cli — Cross-platform Adobe After Effects Bridge (CLI + MCP)

Usage:
  ae-cli mcp                         Start stdio MCP JSON-RPC 2.0 server
  ae-cli doctor [--json]             Diagnose AE installs, File IPC, and optional CEP panel
  ae-cli setup <jsx|cep|uninstall>   Install/remove JSX worker or optional CEP panel
  ae-cli tools [--group <name>]      List all available tools (${listTools().length} total)
  ae-cli call <tool_name> [--json '{}'] [--flag value]
  ae-cli <group> <action> [--flag value]

Groups: ${groups}
`)
}

async function main() {
  const [, , cmd, ...rest] = process.argv
  const { flags, positionals } = parseFlags(rest)

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp()
    return
  }

  if (cmd === 'mcp') {
    startMcpStdioServer()
    return
  }

  if (cmd === 'doctor') {
    const report = await runDoctor()
    if (flags.json) {
      process.stdout.write(JSON.stringify(report, null, 2) + '\n')
    } else {
      process.stdout.write(formatDoctorReport(report) + '\n')
    }
    return
  }

  if (cmd === 'setup') {
    const sub = positionals[0] || 'jsx'
    let res
    if (sub === 'jsx') res = await setupJsx()
    else if (sub === 'cep') res = await setupCep({ enableDebug: flags.debug !== false })
    else if (sub === 'uninstall') res = await uninstallBridge()
    else {
      process.stderr.write(`Unknown setup target: ${sub}. Use jsx, cep, or uninstall.\n`)
      process.exit(1)
    }
    process.stdout.write(JSON.stringify(res, null, 2) + '\n')
    if (!res.ok) process.exit(1)
    return
  }

  if (cmd === 'tools') {
    const group = flags.group
    const tools = listTools({ group })
    if (flags.json) {
      process.stdout.write(JSON.stringify(tools, null, 2) + '\n')
    } else {
      for (const t of tools) {
        process.stdout.write(`${t.group.padEnd(8)} ${t.name.padEnd(26)} ${t.dangerous ? '[!]' : '   '} ${t.description}\n`)
      }
      process.stdout.write(`\nTotal: ${tools.length} tools\n`)
    }
    return
  }

  let toolName
  let args = {}
  if (typeof flags.json === 'object' && flags.json !== null) {
    args = { ...flags.json }
  }
  for (const [k, v] of Object.entries(flags)) {
    if (k === 'json') continue
    args[k] = v
  }

  if (cmd === 'call') {
    toolName = toSnake(positionals[0] || '')
  } else if (TOOL_GROUPS[cmd]) {
    const action = toSnake(positionals[0] || '')
    const candidates = [
      action,
      `${action}_${cmd}`,
      `${cmd}_${action}`,
      `${action}_ae`,
    ]
    const groupToolNames = new Set(TOOL_GROUPS[cmd].map(t => t.name))
    toolName = candidates.find(name => groupToolNames.has(name)) || action
  } else {
    toolName = toSnake(cmd)
  }

  const transport = new AdaptiveTransport()
  const safety = new SafetyGuard()
  try {
    const result = await executeTool(toolName, args, { transport, safety })
    process.stdout.write(JSON.stringify(result, null, 2) + '\n')
    if (!result.ok) process.exit(1)
  } catch (error) {
    const payload = typeof error?.toJSON === 'function'
      ? error.toJSON()
      : { ok: false, error: { code: 'CLI_ERROR', message: String(error?.message || error) } }
    process.stderr.write(JSON.stringify(payload, null, 2) + '\n')
    process.exit(1)
  }
}

main()
