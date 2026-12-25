#!/usr/bin/env node
import { execFile } from 'node:child_process'
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import { MailMcpServer } from '../lib/mcp-server.js'
import { MailService } from '../lib/mail-service.js'
import { startDashboardServer } from '../lib/dashboard.js'
import { detectPresetByEmail } from '../lib/presets.js'
import { detectVaultBackend } from '../lib/vault.js'
import { CAPABILITY_PRESETS } from '../lib/permissions.js'

function openInBrowser(url) {
  if (process.platform === 'darwin') execFile('open', [url], () => {})
  else if (process.platform === 'win32') execFile('cmd', ['/c', 'start', '', url], () => {})
  else execFile('xdg-open', [url], () => {})
}

function printHelp() {
  console.log(`
Winkoo Mail CLI (@winkoo-market/mail)

Usage:
  mail-cli mcp                                   Start stdio MCP server
  mail-cli dashboard [--no-open]                 Start local Web dashboard (127.0.0.1 + token)
  mail-cli add                                   Interactive add-account wizard
  mail-cli list                                  List accounts & permission presets
  mail-cli test [accountId]                      Test connection to an account
  mail-cli permissions show [accountId]          Show global or account policy
  mail-cli permissions preset <accountId> <name> Switch preset (readonly|draft|standard|full)
  mail-cli permissions lock <on|off>             Toggle global emergency read-only lock
  mail-cli cache <status|clear>                  Inspect or clear metadata index cache
  mail-cli audit [--account id] [--limit N]      Show recent audit entries
  mail-cli doctor                                Run environment & safety diagnostics
`)
}

async function cmdAdd(service) {
  const rl = readline.createInterface({ input, output })
  try {
    const email = (await rl.question('邮箱地址 (Email): ')).trim()
    const preset = detectPresetByEmail(email)
    console.log(`已识别服务商: ${preset.label}`)
    console.log(`提示: ${preset.guide.zh}`)
    const displayName = (await rl.question(`显示名称 [${email.split('@')[0]}]: `)).trim() || email.split('@')[0]
    const secret = await rl.question('授权码 / 应用专用密码 (输入将写入加密凭据库): ')
    const permPreset = (await rl.question('初始权限预设 [readonly/draft/standard/full] (默认 draft): ')).trim() || 'draft'

    const account = await service.accounts.addAccount({
      email,
      displayName,
      presetId: preset.id,
      adapter: preset.preferredAdapter,
      authMode: 'password',
    }, secret || null)
    await service.permissions.applyPreset(account.id, CAPABILITY_PRESETS[permPreset] ? permPreset : 'draft')
    console.log(`✅ 已添加账户 ${account.id} (${account.email})，凭据后端: ${account.vaultBackend || 'none'}，权限预设: ${permPreset}`)
  } finally {
    rl.close()
  }
}

async function main() {
  const args = process.argv.slice(2)
  const cmd = args[0] || 'help'

  if (cmd === 'mcp') {
    const server = new MailMcpServer()
    server.startStdio()
    return
  }

  const service = new MailService()

  if (cmd === 'dashboard') {
    const noOpen = args.includes('--no-open')
    const dash = await startDashboardServer({ service })
    console.log(`Winkoo Mail Dashboard running at: ${dash.url}`)
    console.log('Security: bound to 127.0.0.1 with one-time session token. Press Ctrl+C to stop.')
    if (!noOpen) openInBrowser(dash.url)
    return
  }

  if (cmd === 'add') {
    await cmdAdd(service)
    return
  }

  if (cmd === 'list') {
    const summary = await service.listAccountsSummary()
    console.log(JSON.stringify(summary, null, 2))
    return
  }

  if (cmd === 'test') {
    const res = await service.testConnection(args[1])
    console.log(JSON.stringify(res, null, 2))
    return
  }

  if (cmd === 'permissions') {
    const sub = args[1] || 'show'
    if (sub === 'show') {
      const target = args[2]
      const data = target ? await service.permissions.getAccountPolicy(target) : await service.permissions.load()
      console.log(JSON.stringify(data, null, 2))
      return
    }
    if (sub === 'preset') {
      const [, , accountId, preset] = args
      if (!accountId || !preset) throw new Error('Usage: mail-cli permissions preset <accountId> <readonly|draft|standard|full>')
      const data = await service.permissions.applyPreset(accountId, preset)
      console.log(JSON.stringify(data, null, 2))
      return
    }
    if (sub === 'lock') {
      const flag = args[2] === 'on' || args[2] === 'true'
      const data = await service.permissions.updateGlobal({ emergencyReadOnly: flag })
      console.log(JSON.stringify({ emergencyReadOnly: data.global.emergencyReadOnly }, null, 2))
      return
    }
  }

  if (cmd === 'cache') {
    const sub = args[1] || 'status'
    if (sub === 'clear') {
      console.log(JSON.stringify(await service.index.clear(), null, 2))
      return
    }
    console.log(JSON.stringify(await service.index.getStats(), null, 2))
    return
  }

  if (cmd === 'audit') {
    let accountId
    let limit = 30
    for (let i = 1; i < args.length; i++) {
      if (args[i] === '--account' && args[i + 1]) accountId = args[++i]
      if (args[i] === '--limit' && args[i + 1]) limit = Number(args[++i])
    }
    const items = await service.audit.query({ accountId, limit })
    console.log(JSON.stringify(items, null, 2))
    return
  }

  if (cmd === 'doctor') {
    const [summary, backend, indexStats] = await Promise.all([
      service.listAccountsSummary(),
      detectVaultBackend(),
      service.index.getStats(),
    ])
    console.log(JSON.stringify({
      ok: true,
      nodeVersion: process.version,
      vaultBackend: backend,
      index: indexStats,
      ...summary,
    }, null, 2))
    return
  }

  printHelp()
}

main().catch((err) => {
  console.error(err?.message || err)
  process.exit(1)
})
