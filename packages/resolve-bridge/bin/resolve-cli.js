#!/usr/bin/env node
import { startMcpStdioServer } from '../lib/mcp-server.js'
import { runDoctor } from '../lib/doctor.js'
import { setupScript } from '../lib/setup.js'
import { executeTool, listTools } from '../lib/tools.js'
import { AdaptiveResolveTransport } from '../lib/transport.js'
import { SafetyGuard } from '../lib/safety.js'

function parseArgs(argv) {
  const positionals = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token.startsWith('--')) {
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
      name: '@winkoo-market/resolve-bridge',
      commands: ['mcp', 'doctor', 'setup script', 'tools [--group <group>]', 'call <tool_name> [--key value]', 'ping'],
    })
    return
  }

  if (cmd === 'mcp') {
    startMcpStdioServer()
    return
  }

  if (cmd === 'doctor') {
    const report = await runDoctor()
    printJson(report)
    if (!report.ok) process.exitCode = 1
    return
  }

  if (cmd === 'setup' && (sub === 'script' || !sub)) {
    const res = await setupScript({ targetDir: flags.dir })
    printJson(res)
    if (!res.ok) process.exitCode = 1
    return
  }

  if (cmd === 'tools') {
    printJson({ tools: listTools(flags.group).map(t => ({ name: t.name, group: t.group, description: t.description, dangerous: Boolean(t.dangerous) })) })
    return
  }

  const transport = new AdaptiveResolveTransport()
  const safety = new SafetyGuard()

  if (cmd === 'ping') {
    printJson(await executeTool('ping_resolve', {}, { transport, safety }))
    return
  }

  if (cmd === 'call' && sub) {
    printJson(await executeTool(sub, flags, { transport, safety }))
    return
  }

  throw new Error(`Unknown command: ${positionals.join(' ')}`)
}

main().catch((error) => {
  const payload = typeof error?.toJSON === 'function'
    ? error.toJSON()
    : { ok: false, error: { code: error?.code || 'ERROR', message: String(error?.message || error) } }
  printJson(payload)
  process.exitCode = 1
})
