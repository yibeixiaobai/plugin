import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CEP_EXTENSION_ID } from './config.js'
import { AdaptiveTransport } from './transport/index.js'
import { getCepExtensionsDir, runDoctor } from './doctor.js'
import { detectUserAeScriptTargets, setupCep, setupJsx } from './setup.js'
import { COPY } from './locales.js'

const SERVER_NAME = 'ae-bridge'
const PACKAGE_NAME = '@winkoo-market/ae-bridge'
const CLI_PATH = fileURLToPath(new URL('../bin/ae-cli.js', import.meta.url))

async function pathExists(targetPath) {
  try {
    await stat(targetPath)
    return true
  } catch {
    return false
  }
}

async function detectInstallState() {
  const cepInstalled = await pathExists(path.join(getCepExtensionsDir(), CEP_EXTENSION_ID))
  const userTargets = await detectUserAeScriptTargets()
  let jsxInstalled = false
  for (const t of userTargets) {
    if (await pathExists(path.join(t.startupScriptsDir, 'ae-bridge-core.jsx'))) {
      jsxInstalled = true
      break
    }
  }
  return { cepInstalled, jsxInstalled }
}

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
    this.installState = { cepInstalled: false, jsxInstalled: false }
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
        installState: this.installState,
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
    const [probe, installState] = await Promise.all([
      this.transport.probe().catch(() => null),
      detectInstallState().catch(() => this.installState),
    ])
    this.lastProbe = probe
    this.installState = installState
    this.emit()
  }

  async start(kind) {
    const id = randomUUID()
    try {
      if (kind === 'setup-jsx') {
        const res = await setupJsx()
        this.lastProbe = await this.transport.probe().catch(() => null)
        this.installState = await detectInstallState().catch(() => this.installState)
        this.lastNote = res.ok
          ? { zh: `已安装 JSX 到 ${res.target}（${res.scope === 'user' ? '用户目录，免管理员权限' : '系统目录'}）。请重启 After Effects。`, en: `Installed JSX to ${res.target}. Restart After Effects.` }
          : { zh: `安装 JSX 失败：${res.hint || res.error || res.message}`, en: `JSX install failed: ${res.hint || res.error || res.message}` }
        this.finished = { id, kind, outcome: res.ok ? 'succeeded' : 'failed' }
        this.emit()
        return id
      }
      if (kind === 'setup-cep') {
        const res = await setupCep()
        this.lastProbe = await this.transport.probe().catch(() => null)
        this.installState = await detectInstallState().catch(() => this.installState)
        this.lastNote = res.ok
          ? { zh: `已安装可选 CEP 扩展到 ${res.targetDir}，重启 AE 后在菜单「窗口 → 扩展 → AE Bridge」中打开即可自动切换为低延迟 HTTP 通道。`, en: `Installed CEP panel to ${res.targetDir}. Restart AE and open Window > Extensions > AE Bridge.` }
          : { zh: `安装 CEP 失败：${res.error || res.message || '未知错误'}`, en: `CEP install failed: ${res.error || res.message || 'unknown error'}` }
        this.finished = { id, kind, outcome: res.ok ? 'succeeded' : 'failed' }
        this.emit()
        return id
      }
      if (kind === 'retry') {
        await this.ctx.mcpManager.restart(SERVER_NAME)
        this.lastProbe = await this.transport.probe().catch(() => null)
        this.installState = await detectInstallState().catch(() => this.installState)
        this.lastNote = { zh: '已重启 AE Bridge MCP 服务。', en: 'Restarted AE Bridge MCP server.' }
        this.finished = { id, kind, outcome: 'succeeded' }
        this.emit()
        return id
      }
      // default: connect / doctor probe
      const report = await runDoctor({ transport: this.transport })
      this.lastProbe = { active: report.activeTransport, ipc: report.ipc?.health, cep: report.cep?.health }
      this.installState = await detectInstallState().catch(() => this.installState)
      this.lastNote = report.activeTransport
        ? { zh: `已检测到在线通道：${report.activeTransport}`, en: `Active transport: ${report.activeTransport}` }
        : { zh: '未检测到在线 AE 实例，请启动 After Effects 并确认已开启脚本文件写入权限。', en: 'No active AE bridge detected. Start AE and enable file write permissions.' }
      this.finished = { id, kind, outcome: report.activeTransport ? 'succeeded' : 'failed' }
      this.emit()
      return id
    } catch (error) {
      const msg = error?.message || String(error)
      this.ctx.logger?.warn?.(`ae-bridge action "${kind}" failed: ${msg}`)
      this.lastNote = { zh: `操作失败：${msg}`, en: `Action failed: ${msg}` }
      this.finished = { id, kind, outcome: 'failed' }
      this.emit()
      return id
    }
  }

  async cancel() {
    // Synchronous operations; nothing to cancel
  }
}

function presentAeBridgeAccount(view) {
  const probe = view?.account?.probe
  const installState = view?.account?.installState || { cepInstalled: false, jsxInstalled: false }
  const note = view?.account?.note
  const notes = note ? [{ text: note }] : []
  const active = probe?.active
  const cepLabel = installState.cepInstalled
    ? { zh: '重装 CEP', en: 'Reinstall CEP' }
    : { zh: '安装可选 CEP', en: 'Install CEP' }
  const jsxLabel = installState.jsxInstalled
    ? { zh: '更新 JSX', en: 'Update JSX' }
    : { zh: '一键安装 JSX', en: 'Install JSX' }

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
      notes,
    }
  }
  if (active === 'ipc') {
    return {
      phase: 'connected',
      status: installState.cepInstalled
        ? { zh: '已连接 (File IPC · CEP 已安装)', en: 'Connected (File IPC · CEP ready)' }
        : { zh: '已连接 (File IPC)', en: 'Connected (File IPC)' },
      badge: { zh: 'File IPC', en: 'File IPC' },
      detail: installState.cepInstalled
        ? {
            zh: '当前使用 File IPC 通道。重启 AE 并在「窗口 → 扩展 → AE Bridge」打开面板后，将自动升级为 CEP 低延迟通道。',
            en: 'Using File IPC. Restart AE and open Window > Extensions > AE Bridge to upgrade to low-latency CEP HTTP.',
          }
        : {
            zh: '正在通过零签名 File IPC 通道与 After Effects 通信。',
            en: 'Connected via signature-free File IPC transport.',
          },
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' } },
        { label: cepLabel, command: { kind: 'start', operation: 'setup-cep' }, variant: 'ghost' },
      ],
      notes,
    }
  }
  return {
    phase: 'disconnected',
    status: installState.cepInstalled
      ? { zh: '等待 AE 启动 (CEP 已安装)', en: 'Waiting for AE (CEP ready)' }
      : { zh: '等待 AE 启动或配置', en: 'Waiting for AE' },
    badge: { zh: '未连接', en: 'Offline' },
    detail: COPY.activation.description,
    buttons: [
      { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      { label: jsxLabel, command: { kind: 'start', operation: 'setup-jsx' } },
      { label: cepLabel, command: { kind: 'start', operation: 'setup-cep' }, variant: 'ghost' },
    ],
    notes,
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
