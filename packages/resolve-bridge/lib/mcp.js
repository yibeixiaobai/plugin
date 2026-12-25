import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { AdaptiveResolveTransport } from './transport.js'
import { hasInstalledWorker, runDoctor } from './doctor.js'
import { setupScript } from './setup.js'
import { COPY } from './locales.js'

const SERVER_NAME = 'resolve-bridge'
const PACKAGE_NAME = '@winkoo-market/resolve-bridge'
const CLI_PATH = fileURLToPath(new URL('../bin/resolve-cli.js', import.meta.url))

const GUIDANCE = 'Tools named `mcp__resolve-bridge__*` control a local DaVinci Resolve instance via Python Scripting API or Fusion Scripts File IPC.'
  + ' Call `ping_resolve` or `get_project_info` first before editing.'
  + ' Use `export_still` to visually verify color/edit changes.'
  + ' Prefer structured tools over `execute_python`, and pass `confirm: true` only when the user approves destructive or render actions.'

class ResolveBridgeAccount {
  constructor(ctx) {
    this.ctx = ctx
    this.listeners = new Set()
    this.transport = new AdaptiveResolveTransport()
    this.lastProbe = null
    this.workerInstalled = false
    this.lastNote = null
    this.finished = undefined
  }

  dispose() {
    this.listeners.clear()
  }

  emit() {
    for (const listener of this.listeners) listener()
  }

  snapshot() {
    const server = this.ctx.mcpManager.list().find(view => view.name === SERVER_NAME)
    return {
      account: {
        server,
        probe: this.lastProbe,
        workerInstalled: this.workerInstalled,
        note: this.lastNote,
      },
      ...(this.finished === undefined ? {} : { result: this.finished }),
    }
  }

  observe(listener) {
    this.listeners.add(listener)
    const stop = this.ctx.on('mcp-manager/status', (name) => {
      if (name === SERVER_NAME) listener()
    })
    return () => {
      this.listeners.delete(listener)
      stop()
    }
  }

  async refresh() {
    const [probe, workerInstalled] = await Promise.all([
      this.transport.probe().catch(() => null),
      hasInstalledWorker().catch(() => false),
    ])
    this.lastProbe = probe
    this.workerInstalled = workerInstalled
    this.emit()
  }

  async start(kind) {
    const id = randomUUID()
    try {
      if (kind === 'setup-script') {
        const res = await setupScript()
        this.workerInstalled = res.ok || this.workerInstalled
        this.lastProbe = await this.transport.probe().catch(() => null)
        this.lastNote = res.ok
          ? { zh: `已安装 Resolve Utility 脚本到 ${res.target}。`, en: `Installed Resolve Utility script to ${res.target}.` }
          : { zh: `安装脚本失败：${res.error}`, en: `Script install failed: ${res.error}` }
        this.finished = { id, kind, outcome: res.ok ? 'succeeded' : 'failed' }
        this.emit()
        return id
      }
      if (kind === 'retry') {
        await this.ctx.mcpManager.restart(SERVER_NAME)
        await this.refresh()
        this.lastNote = { zh: '已重启 Resolve Bridge MCP 服务。', en: 'Restarted Resolve Bridge MCP server.' }
        this.finished = { id, kind, outcome: 'succeeded' }
        this.emit()
        return id
      }
      const report = await runDoctor({ transport: this.transport })
      this.lastProbe = report.probe
      this.workerInstalled = report.workerInstalled
      this.lastNote = report.activeTransport
        ? { zh: `已连接 DaVinci Resolve（通道：${report.activeTransport}）`, en: `Connected to DaVinci Resolve (${report.activeTransport})` }
        : { zh: '未检测到在线 DaVinci Resolve，请开启 Studio 外部脚本权限或运行 Utility 桥接脚本。', en: 'Resolve offline. Enable Studio external scripting or run the Utility worker script.' }
      this.finished = { id, kind, outcome: report.activeTransport ? 'succeeded' : 'failed' }
      this.emit()
      return id
    } catch (error) {
      const msg = error?.message || String(error)
      this.lastNote = { zh: `操作失败：${msg}`, en: `Action failed: ${msg}` }
      this.finished = { id, kind, outcome: 'failed' }
      this.emit()
      return id
    }
  }

  async cancel() {}
}

function presentAccount(view) {
  const probe = view?.account?.probe
  const workerInstalled = Boolean(view?.account?.workerInstalled)
  const notes = view?.account?.note ? [{ text: view.account.note }] : []
  const scriptLabel = workerInstalled
    ? { zh: '更新 Utility 脚本', en: 'Update Utility script' }
    : { zh: '安装 Utility 脚本', en: 'Install Utility script' }

  if (probe?.active) {
    return {
      phase: 'connected',
      status: { zh: `已连接 (${probe.active})`, en: `Connected (${probe.active})` },
      badge: { zh: probe.active === 'direct' ? 'Studio API' : 'File IPC', en: probe.active },
      detail: { zh: '已连接本地 DaVinci Resolve 实例。', en: 'Connected to the local DaVinci Resolve instance.' },
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' } },
        { label: { zh: '重启桥接', en: 'Restart' }, command: { kind: 'start', operation: 'retry' }, variant: 'ghost' },
      ],
      notes,
    }
  }

  return {
    phase: 'disconnected',
    status: workerInstalled
      ? { zh: '等待 Resolve 启动 (脚本已安装)', en: 'Waiting for Resolve (script ready)' }
      : { zh: '等待 Resolve 配置或启动', en: 'Waiting for Resolve' },
    badge: { zh: '未连接', en: 'Offline' },
    detail: COPY.activation.description,
    buttons: [
      { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      { label: scriptLabel, command: { kind: 'start', operation: 'setup-script' } },
    ],
    notes,
  }
}

export const name = 'resolve-bridge-mcp'
export const inject = ['mcpManager']

export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'stdio',
    command: process.execPath,
    args: [CLI_PATH, 'mcp'],
    toolLoading: 'on-demand',
  })

  ctx.inject(['systemPrompt'], (scope) => {
    scope.systemPrompt.section({
      name: SERVER_NAME,
      order: scope.systemPrompt.getSectionOrder('MCP_SERVERS'),
      text: GUIDANCE,
    })
  })

  ctx.inject(['connectorAccounts'], (scope) => {
    const account = new ResolveBridgeAccount(scope)
    scope.effect(() => () => account.dispose(), 'resolve-bridge: status account')
    scope.effect(
      () => scope.connectorAccounts.register({
        key: 'resolve-bridge:local',
        packageName: PACKAGE_NAME,
        source: account,
        copy: {
          title: COPY.title,
          hint: COPY.hint,
          activation: { ...COPY.activation, connect: COPY.connect },
        },
        operations: [
          { kind: 'connect', notice: COPY.notice.checked },
          { kind: 'setup-script', notice: COPY.notice.installedScript },
          { kind: 'retry' },
        ],
        present: presentAccount,
      }),
      'resolve-bridge: Plugins page account',
    )
  })
}
