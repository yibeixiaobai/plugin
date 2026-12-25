import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { BlenderSocketTransport } from './transport.js'
import { hasInstalledAddon, runDoctor } from './doctor.js'
import { setupAddon } from './setup.js'
import { COPY } from './locales.js'

const SERVER_NAME = 'blender-bridge'
const PACKAGE_NAME = '@winkoo-market/blender-bridge'
const CLI_PATH = fileURLToPath(new URL('../bin/blender-cli.js', import.meta.url))

const GUIDANCE = 'Tools named `mcp__blender-bridge__*` control a local Blender instance via TCP Socket (default 127.0.0.1:9876, compatible with `mcp-for-blender`).'
  + ' Call `ping_blender` or `get_scene_info` first before editing.'
  + ' Use `get_viewport_screenshot` or `render_image` after major changes for visual verification.'
  + ' Prefer structured tools over `execute_python`, and pass `confirm: true` only when the user approves destructive actions.'

class BlenderBridgeAccount {
  constructor(ctx) {
    this.ctx = ctx
    this.listeners = new Set()
    this.transport = new BlenderSocketTransport()
    this.lastProbe = null
    this.addonInstalled = false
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
        addonInstalled: this.addonInstalled,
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
    const [probe, addonInstalled] = await Promise.all([
      this.transport.probe().catch(() => null),
      hasInstalledAddon().catch(() => false),
    ])
    this.lastProbe = probe
    this.addonInstalled = addonInstalled
    this.emit()
  }

  async start(kind) {
    const id = randomUUID()
    try {
      if (kind === 'setup-addon') {
        const res = await setupAddon()
        this.addonInstalled = res.ok || this.addonInstalled
        this.lastProbe = await this.transport.probe().catch(() => null)
        this.lastNote = res.ok
          ? { zh: `已安装 Blender Add-on 到 ${res.target}。请在 Blender 偏好设置中启用并启动服务。`, en: `Installed Blender Add-on to ${res.target}. Enable it in Blender Preferences.` }
          : { zh: `安装 Add-on 失败：${res.error}`, en: `Add-on install failed: ${res.error}` }
        this.finished = { id, kind, outcome: res.ok ? 'succeeded' : 'failed' }
        this.emit()
        return id
      }
      if (kind === 'retry') {
        await this.ctx.mcpManager.restart(SERVER_NAME)
        await this.refresh()
        this.lastNote = { zh: '已重启 Blender Bridge MCP 服务。', en: 'Restarted Blender Bridge MCP server.' }
        this.finished = { id, kind, outcome: 'succeeded' }
        this.emit()
        return id
      }
      const report = await runDoctor({ transport: this.transport })
      this.lastProbe = report.probe
      this.addonInstalled = report.addonInstalled
      this.lastNote = report.connected
        ? { zh: `已连接 Blender（${report.socket.host}:${report.socket.port}）`, en: `Connected to Blender (${report.socket.host}:${report.socket.port})` }
        : { zh: '未检测到在线 Blender Add-on，请启动 Blender 并开启 N 面板中的 Start Server。', en: 'Blender Add-on offline. Start Blender and click Start Server in the N-panel.' }
      this.finished = { id, kind, outcome: report.connected ? 'succeeded' : 'failed' }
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
  const addonInstalled = Boolean(view?.account?.addonInstalled)
  const notes = view?.account?.note ? [{ text: view.account.note }] : []
  const addonLabel = addonInstalled
    ? { zh: '更新 Add-on', en: 'Update Add-on' }
    : { zh: '一键安装 Add-on', en: 'Install Add-on' }

  if (probe?.connected) {
    return {
      phase: 'connected',
      status: { zh: '已连接 (TCP Socket)', en: 'Connected (TCP Socket)' },
      badge: { zh: `:${probe.port}`, en: `:${probe.port}` },
      detail: { zh: '正在通过本地 TCP Socket 与 Blender Add-on 通信。', en: 'Connected to the Blender Add-on over local TCP Socket.' },
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' } },
        { label: { zh: '重启桥接', en: 'Restart' }, command: { kind: 'start', operation: 'retry' }, variant: 'ghost' },
      ],
      notes,
    }
  }

  return {
    phase: 'disconnected',
    status: addonInstalled
      ? { zh: '等待 Blender 启动 (Add-on 已安装)', en: 'Waiting for Blender (Add-on ready)' }
      : { zh: '等待 Blender 配置或启动', en: 'Waiting for Blender' },
    badge: { zh: '未连接', en: 'Offline' },
    detail: COPY.activation.description,
    buttons: [
      { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      { label: addonLabel, command: { kind: 'start', operation: 'setup-addon' } },
    ],
    notes,
  }
}

export const name = 'blender-bridge-mcp'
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
    const account = new BlenderBridgeAccount(scope)
    scope.effect(() => () => account.dispose(), 'blender-bridge: status account')
    scope.effect(
      () => scope.connectorAccounts.register({
        key: 'blender-bridge:local',
        packageName: PACKAGE_NAME,
        source: account,
        copy: {
          title: COPY.title,
          hint: COPY.hint,
          activation: { ...COPY.activation, connect: COPY.connect },
        },
        operations: [
          { kind: 'connect', notice: COPY.notice.checked },
          { kind: 'setup-addon', notice: COPY.notice.installedAddon },
          { kind: 'retry' },
        ],
        present: presentAccount,
      }),
      'blender-bridge: Plugins page account',
    )
  })
}
