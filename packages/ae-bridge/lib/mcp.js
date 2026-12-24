import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { AdaptiveTransport } from './transport/index.js'
import { runDoctor } from './doctor.js'
import { setupCep, setupJsx } from './setup.js'
import { COPY } from './locales.js'

const SERVER_NAME = 'ae-bridge'
const PACKAGE_NAME = '@winkoo-market/ae-bridge'
const CLI_PATH = fileURLToPath(new URL('../bin/ae-cli.js', import.meta.url))

const GUIDANCE = 'Tools named `mcp__ae-bridge__*` control a local Adobe After Effects instance via adaptive File IPC or optional CEP HTTP bridge.'
  + ' Call `ping_ae` or `get_project_info` first before editing.'
  + ' After major visual changes, use `capture_frame` to render a PNG preview for verification.'
  + ' All write operations are wrapped in an After Effects Undo group.'
  + ' Prefer structured tools over `execute_jsx`, and pass `confirm: true` only when the user approves destructive actions.'

class AeBridgeAccount {
  constructor(ctx) {
    this.ctx = ctx
    this.listeners = new Set()
    this.transport = new AdaptiveTransport()
    this.lastProbe = null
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
    this.lastProbe = await this.transport.probe().catch(() => null)
    this.emit()
  }

  async start(kind) {
    const id = randomUUID()
    if (kind === 'setup-jsx') {
      const res = await setupJsx()
      this.lastProbe = await this.transport.probe().catch(() => null)
      this.finished = { id, kind, outcome: res.ok ? 'succeeded' : 'failed' }
      this.emit()
      return id
    }
    if (kind === 'setup-cep') {
      const res = await setupCep()
      this.lastProbe = await this.transport.probe().catch(() => null)
      this.finished = { id, kind, outcome: res.ok ? 'succeeded' : 'failed' }
      this.emit()
      return id
    }
    if (kind === 'retry') {
      await this.ctx.mcpManager.restart(SERVER_NAME)
      this.lastProbe = await this.transport.probe().catch(() => null)
      this.finished = { id, kind, outcome: 'succeeded' }
      this.emit()
      return id
    }
    // default: connect / doctor probe
    const report = await runDoctor({ transport: this.transport }).catch(() => null)
    this.lastProbe = report ? { active: report.activeTransport, ipc: report.ipc?.health, cep: report.cep?.health } : null
    this.finished = { id, kind, outcome: report?.activeTransport ? 'succeeded' : 'failed' }
    this.emit()
    return id
  }

  async cancel() {
    // Synchronous operations; nothing to cancel
  }
}

function presentAeBridgeAccount(view) {
  const probe = view?.account?.probe
  const active = probe?.active
  if (active === 'cep') {
    return {
      phase: 'connected',
      status: { zh: '已连接 (CEP 低延迟)', en: 'Connected (CEP)' },
      badge: { zh: 'CEP 在线', en: 'CEP' },
      detail: {
        zh: '已自动切换到可选 CEP 本地 HTTP 通道，响应延迟最低。',
        en: 'Automatically upgraded to the optional low-latency CEP HTTP transport.',
      },
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' } },
        { label: { zh: '重启桥接', en: 'Restart' }, command: { kind: 'start', operation: 'retry' }, variant: 'ghost' },
      ],
      notes: [],
    }
  }
  if (active === 'ipc') {
    return {
      phase: 'connected',
      status: { zh: '已连接 (File IPC)', en: 'Connected (File IPC)' },
      badge: { zh: 'File IPC', en: 'File IPC' },
      detail: {
        zh: '正在通过零签名 File IPC 通道与 After Effects 通信。',
        en: 'Connected via signature-free File IPC transport.',
      },
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' } },
        { label: { zh: '安装可选 CEP', en: 'Install CEP' }, command: { kind: 'start', operation: 'setup-cep' }, variant: 'ghost' },
      ],
      notes: [],
    }
  }
  return {
    phase: 'disconnected',
    status: { zh: '等待 AE 启动或配置', en: 'Waiting for AE' },
    badge: { zh: '未连接', en: 'Offline' },
    detail: COPY.activation.description,
    buttons: [
      { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      { label: { zh: '一键安装 JSX', en: 'Install JSX' }, command: { kind: 'start', operation: 'setup-jsx' } },
      { label: { zh: '安装可选 CEP', en: 'Install CEP' }, command: { kind: 'start', operation: 'setup-cep' }, variant: 'ghost' },
    ],
    notes: [],
  }
}

/** Cordis plugin name. */
export const name = 'ae-bridge-mcp'

/** Service required to register the AE Bridge MCP server. */
export const inject = ['mcpManager']

/**
 * Register the local stdio AE Bridge MCP server, system prompt guidance,
 * and Winkoo Plugins page status card.
 * @param {import('@winkoo/cordis').Context} ctx
 */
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
    const account = new AeBridgeAccount(scope)
    scope.effect(() => () => account.dispose(), 'ae-bridge: status account')
    scope.effect(
      () => scope.connectorAccounts.register({
        key: 'ae-bridge:local',
        packageName: PACKAGE_NAME,
        source: account,
        copy: {
          title: COPY.title,
          hint: COPY.hint,
          activation: {
            ...COPY.activation,
            connect: COPY.connect,
          },
        },
        operations: [
          { kind: 'connect', notice: COPY.notice.checked },
          { kind: 'setup-jsx', notice: COPY.notice.installedJsx },
          { kind: 'setup-cep', notice: COPY.notice.installedCep },
          { kind: 'retry' },
        ],
        present: presentAeBridgeAccount,
      }),
      'ae-bridge: Plugins page account',
    )
  })
}
