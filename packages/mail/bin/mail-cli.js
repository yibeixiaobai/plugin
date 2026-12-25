#!/usr/bin/env node
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import { MailMcpServer } from '../lib/mcp-server.js'
import { MailService } from '../lib/mail-service.js'
import { detectPresetByEmail } from '../lib/presets.js'
import { detectVaultBackend } from '../lib/vault.js'
import { CAPABILITY_PRESETS, PERMISSION_STATES } from '../lib/permissions.js'

function printHelp() {
  console.log(`
邮件插件 CLI (@winkoo-market/mail)

Usage:
  mail-cli mcp                                        启动 MCP 服务
  mail-cli add                                        交互式添加邮箱
  mail-cli list                                       查看已添加的邮箱
  mail-cli test [accountId]                           测试邮箱连接
  mail-cli permissions show [accountId]               查看权限设置
  mail-cli permissions set <accountId> <cap> <state>  设置单项权限 (allow|ask|deny|ungranted)
  mail-cli permissions preset <accountId> <name>      切换预设 (readonly|draft|standard|full)
  mail-cli permissions lock <on|off>                  暂停/恢复所有发送与修改
  mail-cli cache <status|clear>                       查看或清空本地标题缓存
  mail-cli audit [--account id] [--limit N]           查看操作记录
  mail-cli doctor                                     检查运行状态
`)
}

async function cmdAdd(service) {
  const rl = readline.createInterface({ input, output })
  try {
    const email = (await rl.question('邮箱地址: ')).trim()
    const preset = detectPresetByEmail(email)
    console.log(`已识别邮箱: ${preset.label}`)
    console.log(`获取密码提示: ${preset.guide.zh}`)
    const displayName = (await rl.question(`显示名称 [${email.split('@')[0]}]: `)).trim() || email.split('@')[0]
    const secret = await rl.question('授权码 / 应用专用密码（将安全加密保存）: ')

    const account = await service.accounts.addAccount({
      email,
      displayName,
      presetId: preset.id,
      adapter: preset.preferredAdapter,
      authMode: 'password',
    }, secret || null)
    await service.permissions.applyPreset(account.id, 'draft')
    console.log(`✅ 已添加邮箱 ${account.email}（默认仅允许查看和写草稿，发信前会向你确认）`)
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
    if (sub === 'set') {
      const [, , accountId, capability, state] = args
      if (!accountId || !capability || !PERMISSION_STATES.includes(state)) {
        throw new Error('Usage: mail-cli permissions set <accountId> <capability> <allow|ask|deny|ungranted>')
      }
      const data = await service.permissions.setCapabilityState(accountId, capability, state)
      console.log(JSON.stringify({ accountId, capability, state, capabilities: data.capabilities }, null, 2))
      return
    }
    if (sub === 'preset') {
      const [, , accountId, preset] = args
      if (!accountId || !CAPABILITY_PRESETS[preset]) {
        throw new Error('Usage: mail-cli permissions preset <accountId> <readonly|draft|standard|full>')
      }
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
