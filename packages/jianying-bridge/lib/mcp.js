import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { runDoctor } from './doctor.js'
import { setupDeps } from './setup.js'
import { COPY } from './locales.js'

const SERVER_NAME = 'jianying-bridge'
const PACKAGE_NAME = '@winkoo-market/jianying-bridge'
const CLI_PATH = fileURLToPath(new URL('../bin/jianying-cli.js', import.meta.url))

const GUIDANCE = 'Tools named `mcp__jianying-bridge__*` manage and generate local Jianying / CapCut drafts offline.'
  + ' Call `check_jianying_env` or `list_drafts` first.'
  + ' Always run `backup_draft` before modifying an existing draft.'
  + ' Use `clone_template_draft` for batch template workflows, and `create_draft_from_spec` when `pyJianYingDraft` / `pyCapCut` is installed.'

class JianyingBridgeAccount {
  constructor(ctx) {
    this.ctx = ctx
    this.listeners = new Set()
    this.lastReport = null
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
        report: this.lastReport,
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
    this.lastReport = await runDoctor().catch(() => null)
    this.emit()
  }

  async start(kind) {
    const id = randomUUID()
    try {
      if (kind === 'setup-deps') {
        const res = await setupDeps()
        this.lastReport = await runDoctor().catch(() => null)
        this.lastNote = res.ok
          ? { zh: `已安装 ${res.package}。`, en: `Installed ${res.package}.` }
          : { zh: `安装 ${res.package} 失败：${res.error || res.output}`, en: `Failed to install ${res.package}: ${res.error || res.output}` }
        this.finished = { id, kind, outcome: res.ok ? 'succeeded' : 'failed' }
        this.emit()
        return id
      }
      if (kind === 'retry') {
        await this.ctx.mcpManager.restart(SERVER_NAME)
        await this.refresh()
        this.lastNote = { zh: '已重启 Jianying Bridge MCP 服务。', en: 'Restarted Jianying Bridge MCP server.' }
        this.finished = { id, kind, outcome: 'succeeded' }
        this.emit()
        return id
      }
      const report = await runDoctor()
      this.lastReport = report
      this.lastNote = report.draftsDirExists
        ? { zh: `已检测到草稿目录（${report.draftCount} 个草稿）。`, en: `Detected drafts folder (${report.draftCount} drafts).` }
        : { zh: '未检测到默认草稿目录，可设置 JIANYING_DRAFTS_DIR。', en: 'Default drafts folder not found. Set JIANYING_DRAFTS_DIR if custom.' }
      this.finished = { id, kind, outcome: report.ok ? 'succeeded' : 'failed' }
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
  const report = view?.account?.report
  const notes = view?.account?.note ? [{ text: view.account.note }] : []
  const hasPy = Boolean(report?.pythonDeps?.pyJianYingDraft || report?.pythonDeps?.pyCapCut)
  const depsLabel = hasPy
    ? { zh: '更新 Python 依赖', en: 'Update Python deps' }
    : { zh: '安装 pyJianYingDraft', en: 'Install pyJianYingDraft' }

  if (report?.ok) {
    return {
      phase: 'connected',
      status: hasPy
        ? { zh: '就绪 (草稿 + Python 引擎)', en: 'Ready (Drafts + Python)' }
        : { zh: '就绪 (离线草稿模式)', en: 'Ready (Offline draft mode)' },
      badge: hasPy ? { zh: '完整模式', en: 'Full' } : { zh: '离线模式', en: 'Offline' },
      detail: {
        zh: report.draftsDirExists
          ? `草稿目录已就绪，共 ${report.draftCount} 个本地草稿。`
          : 'Python 草稿引擎已就绪，可指定目标目录生成草稿。',
        en: report.draftsDirExists
          ? `Drafts folder ready (${report.draftCount} drafts).`
          : 'Python draft engine ready.',
      },
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' } },
        { label: depsLabel, command: { kind: 'start', operation: 'setup-deps' }, variant: 'ghost' },
      ],
      notes,
    }
  }

  return {
    phase: 'disconnected',
    status: { zh: '待检测或配置草稿目录', en: 'Needs setup or check' },
    badge: { zh: '待配置', en: 'Setup' },
    detail: COPY.activation.description,
    buttons: [
      { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      { label: depsLabel, command: { kind: 'start', operation: 'setup-deps' } },
    ],
    notes,
  }
}

export const name = 'jianying-bridge-mcp'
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
    const account = new JianyingBridgeAccount(scope)
    scope.effect(() => () => account.dispose(), 'jianying-bridge: status account')
    scope.effect(
      () => scope.connectorAccounts.register({
        key: 'jianying-bridge:local',
        packageName: PACKAGE_NAME,
        source: account,
        copy: {
          title: COPY.title,
          hint: COPY.hint,
          activation: { ...COPY.activation, connect: COPY.connect },
        },
        operations: [
          { kind: 'connect', notice: COPY.notice.checked },
          { kind: 'setup-deps', notice: COPY.notice.installedDeps },
          { kind: 'retry' },
        ],
        present: presentAccount,
      }),
      'jianying-bridge: Plugins page account',
    )
  })
}
