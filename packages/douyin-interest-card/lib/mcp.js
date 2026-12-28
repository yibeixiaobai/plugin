import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { runDoctor } from './doctor.js'
import { installInterestCardCli } from './installer.js'
import { AuthCoordinator } from './auth.js'
import { COPY } from './locales.js'

const SERVER_NAME = 'douyin-interest-card'
const PACKAGE_NAME = '@winkoo-market/douyin-interest-card'
const PLUGIN_VERSION = '1.1.0'
const CLI_PATH = fileURLToPath(new URL('../bin/douyin-interest-card-cli.js', import.meta.url))

const GUIDANCE = 'Tools named `mcp__douyin-interest-card__*` manage onboarding, login, and project collaboration for Douyin Interest Card (`@open-dy/interest-card-cli`).'
  + ' Call `check_interest_card_env` first.'
  + ' Never read, assemble, or ask the user for cookies.'
  + ' When `start_interest_card_login` returns `status: "awaiting_authorization"`, you MUST send `data.userMessage` verbatim in your final reply so the full `https://creator.douyin.com/...` URL is preserved.'
  + ' After login succeeds, immediately call `read_entry_skill` and `list_interest_cards`.'
  + ' Render card lists as normal Markdown numbered items (`1. [<name>](<url>)（<updatedAtText>）`), never inside a code block.'

class DouyinInterestCardAccount {
  constructor(ctx) {
    this.ctx = ctx
    this.auth = new AuthCoordinator()
    this.listeners = new Set()
    this.lastReport = null
    this.lastNote = null
    this.active = undefined
    this.finished = undefined
    this.disposed = false
  }

  dispose() {
    this.disposed = true
    if (this.active) {
      this.active.abort.abort()
      this.active = undefined
    }
    this.listeners.clear()
  }

  emit() {
    for (const listener of this.listeners) listener()
  }

  snapshot() {
    const server = this.ctx.mcpManager.list().find(view => view.name === SERVER_NAME)
    if (this.active) {
      return {
        account: {
          server,
          report: this.lastReport,
          note: this.lastNote,
          authStatus: this.active.status,
          expiresAtText: this.active.expiresAtText,
        },
        operation: {
          id: this.active.id,
          kind: 'connect',
          phase: 'waiting-browser',
          cancellable: true,
          ...(this.active.authorizationUrl ? { authorizationUrl: this.active.authorizationUrl } : {}),
        },
      }
    }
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
      if (kind === 'install') {
        const res = await installInterestCardCli()
        this.lastReport = await runDoctor().catch(() => null)
        if (res.ok) {
          const version = res.data?.cli?.version || this.lastReport?.cli?.version || ''
          this.lastNote = {
            zh: `已安装兴趣卡 CLI${version ? `（${version}）` : ''}。`,
            en: `Installed Interest Card CLI${version ? ` (${version})` : ''}.`,
          }
          this.finished = { id, kind, outcome: 'succeeded' }
        } else {
          const cmdHint = res.error?.details?.installCommand
          this.lastNote = {
            zh: cmdHint
              ? `安装需要手动执行：${cmdHint}`
              : `安装失败：${res.error?.message || '未知错误'}`,
            en: cmdHint
              ? `Run manually in your terminal: ${cmdHint}`
              : `Installation failed: ${res.error?.message || 'unknown error'}`,
          }
          this.finished = { id, kind, outcome: 'failed' }
        }
        this.emit()
        return id
      }

      if (kind === 'connect') {
        if (this.active) return this.active.id
        this.finished = undefined
        const loginRes = await this.auth.startLogin({ mode: 'link', autoInstall: true })
        if (!loginRes.ok) {
          const cmdHint = loginRes.error?.details?.installCommand
          this.lastReport = await runDoctor().catch(() => null)
          this.lastNote = {
            zh: cmdHint
              ? `[v${PLUGIN_VERSION}] 自动安装 CLI 需要手动执行：${cmdHint}`
              : `[v${PLUGIN_VERSION}] 连接失败：${loginRes.error?.message || '未知错误'}`,
            en: cmdHint
              ? `[v${PLUGIN_VERSION}] Run manually in your terminal: ${cmdHint}`
              : `[v${PLUGIN_VERSION}] Connect failed: ${loginRes.error?.message || 'unknown error'}`,
          }
          this.finished = { id, kind, outcome: 'failed' }
          this.emit()
          return id
        }

        const status = loginRes.data?.status
        const installedNote = loginRes.data?.installedCli?.version
          ? `（已自动安装 CLI ${loginRes.data.installedCli.version}）`
          : ''
        if (status === 'authorized') {
          this.lastReport = await runDoctor().catch(() => null)
          this.lastNote = {
            zh: `抖音创作者中心已完成授权${installedNote}。`,
            en: `Douyin Creator Center authorized${loginRes.data?.installedCli?.version ? ` (installed CLI ${loginRes.data.installedCli.version})` : ''}.`,
          }
          this.finished = { id, kind, outcome: 'succeeded' }
          this.emit()
          return id
        }

        const abort = new AbortController()
        this.active = {
          id,
          abort,
          status,
          authorizationUrl: loginRes.data?.authorizationUrl || undefined,
          expiresAtText: loginRes.data?.expiresAtText || '',
        }
        this.lastNote = loginRes.data?.userMessage
          ? { zh: loginRes.data.userMessage, en: loginRes.data.userMessage }
          : (installedNote ? { zh: `已自动安装 CLI，请继续完成授权。`, en: 'CLI installed automatically. Continue authorization.' } : null)
        this.emit()

        if (status === 'awaiting_authorization') {
          void this.watchAuthorization(id, abort.signal)
        }
        return id
      }

      if (kind === 'sign-out') {
        if (this.active) {
          this.active.abort.abort()
          this.active = undefined
        }
        const res = await this.auth.logout({ remote: false })
        this.lastReport = await runDoctor().catch(() => null)
        if (res.ok) {
          this.lastNote = {
            zh: '已退出抖音创作者中心登录。',
            en: 'Signed out of Douyin Creator Center.',
          }
          this.finished = { id, kind, outcome: 'succeeded' }
        } else {
          this.lastNote = {
            zh: `[v${PLUGIN_VERSION}] 退出登录失败：${res.error?.message || '未知错误'}`,
            en: `[v${PLUGIN_VERSION}] Sign out failed: ${res.error?.message || 'unknown error'}`,
          }
          this.finished = { id, kind, outcome: 'failed' }
        }
        this.emit()
        return id
      }

      if (kind === 'retry') {
        await this.ctx.mcpManager.restart(SERVER_NAME)
        await this.refresh()
        this.lastNote = {
          zh: '已重启抖音兴趣卡 MCP 服务。',
          en: 'Restarted Douyin Interest Card MCP server.',
        }
        this.finished = { id, kind, outcome: 'succeeded' }
        this.emit()
        return id
      }

      const report = await runDoctor()
      this.lastReport = report
      if (!report.cli.installed) {
        this.lastNote = { zh: '未检测到 interest-card-cli，请先一键安装。', en: 'interest-card-cli not installed yet.' }
      } else if (report.authStatus === 'authorized') {
        this.lastNote = { zh: `已连接（${report.cli.version || 'ready'}）。`, en: `Connected (${report.cli.version || 'ready'}).` }
      } else {
        this.lastNote = { zh: 'CLI 已安装，等待授权登录抖音创作者中心。', en: 'CLI installed. Authorization required.' }
      }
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

  async watchAuthorization(id, signal) {
    const res = await this.auth.waitForAuthorization({ signal })
    if (this.disposed || signal.aborted || this.active?.id !== id) return
    this.active = undefined
    if (res.ok && res.data?.status === 'authorized') {
      this.lastReport = await runDoctor().catch(() => null)
      this.lastNote = { zh: '授权成功，可以开始拉取或创建兴趣卡。', en: 'Authorized successfully.' }
      this.finished = { id, kind: 'connect', outcome: 'succeeded' }
    } else if (res.data?.status === 'awaiting_authorization') {
      this.lastNote = res.data.userMessage
        ? { zh: res.data.userMessage, en: res.data.userMessage }
        : { zh: '授权链接已刷新，请重新打开确认。', en: 'Authorization link refreshed.' }
      this.finished = { id, kind: 'connect', outcome: 'failed' }
    } else {
      this.lastNote = {
        zh: `授权未完成：${res.error?.message || '请重试'}`,
        en: `Authorization did not complete: ${res.error?.message || 'retry'}`,
      }
      this.finished = { id, kind: 'connect', outcome: 'failed' }
    }
    this.emit()
  }

  async cancel(id) {
    if (this.active?.id !== id) return
    this.active.abort.abort()
    this.active = undefined
    this.lastNote = { zh: '已取消等待授权。', en: 'Authorization wait cancelled.' }
    this.finished = { id, kind: 'connect', outcome: 'cancelled' }
    this.emit()
  }
}

function presentAccount(view) {
  const report = view?.account?.report
  const operation = view?.operation
  const notes = view?.account?.note ? [{ text: view.account.note }] : []

  if (operation) {
    const isScan = view?.account?.authStatus === 'awaiting_scan'
    return {
      phase: 'connecting',
      status: isScan
        ? { zh: '等待抖音 App 扫码', en: 'Waiting for QR scan' }
        : { zh: '等待浏览器授权', en: 'Waiting for browser' },
      badge: { zh: '授权中', en: 'Authorizing' },
      detail: {
        zh: isScan
          ? '请在抖音 App 中扫码确认登录。'
          : '请在已登录抖音创作者中心的浏览器中打开授权链接并点击「确认授权」。',
        en: isScan
          ? 'Scan the QR code in the Douyin app to confirm login.'
          : 'Open the authorization URL in a browser signed in to Douyin Creator Center and confirm.',
      },
      buttons: [
        ...(operation.authorizationUrl
          ? [{ label: COPY.openBrowser, command: { kind: 'open' }, variant: 'primary' }]
          : []),
        { label: COPY.cancel, command: { kind: 'cancel' }, variant: 'ghost' },
      ],
      notes,
    }
  }

  if (!report) {
    return {
      phase: 'checking',
      status: { zh: '检查环境中', en: 'Checking' },
      buttons: [{ label: COPY.check, command: { kind: 'start', operation: 'check' } }],
      notes,
    }
  }

  if (!report.cli?.installed) {
    return {
      phase: 'disconnected',
      status: { zh: '未连接（将自动安装 CLI）', en: 'Not connected (auto-installs CLI)' },
      badge: { zh: '待连接', en: 'Setup' },
      detail: COPY.activation.description,
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
        { label: COPY.check, command: { kind: 'start', operation: 'check' }, variant: 'ghost' },
      ],
      notes,
    }
  }

  if (report.authStatus === 'authorized') {
    const ver = report.cli.version || 'ready'
    const account = report.account
    const accountLabel = account?.displayName || null
    const expiresLabel = account?.expiresAt
      ? account.expiresAt.slice(0, 10)
      : null
    const detailZhParts = []
    const detailEnParts = []
    if (accountLabel) {
      detailZhParts.push(`当前账号：${accountLabel}`)
      detailEnParts.push(`Account: ${accountLabel}`)
    } else {
      detailZhParts.push('已授权抖音创作者中心')
      detailEnParts.push('Authorized with Douyin Creator Center')
    }
    if (account?.creatorUid && account.email) {
      detailZhParts.push(`UID：${account.creatorUid}`)
      detailEnParts.push(`UID: ${account.creatorUid}`)
    }
    if (expiresLabel) {
      detailZhParts.push(`有效期至 ${expiresLabel}`)
      detailEnParts.push(`Expires ${expiresLabel}`)
    }
    return {
      phase: 'connected',
      status: accountLabel
        ? { zh: `已登录：${accountLabel}`, en: `Signed in: ${accountLabel}` }
        : { zh: `已连接 (${ver})`, en: `Connected (${ver})` },
      badge: { zh: '已连接', en: 'Connected' },
      detail: {
        zh: `${detailZhParts.join(' · ')}（CLI ${ver}）`,
        en: `${detailEnParts.join(' · ')} (CLI ${ver})`,
      },
      buttons: [
        { label: COPY.check, command: { kind: 'start', operation: 'check' } },
        { label: COPY.relogin, command: { kind: 'start', operation: 'connect' }, variant: 'ghost' },
        {
          label: COPY.signOut,
          command: { kind: 'start', operation: 'sign-out' },
          variant: 'ghost',
          confirm: {
            title: COPY.signOutConfirm.title,
            body: COPY.signOutConfirm.body,
            confirmLabel: COPY.signOutConfirm.confirmLabel,
          },
        },
      ],
      notes,
    }
  }

  return {
    phase: 'disconnected',
    status: { zh: '未登录创作者中心', en: 'Not signed in' },
    badge: { zh: '待授权', en: 'Auth' },
    detail: {
      zh: 'CLI 已就绪。点击连接获取创作者中心授权链接（不读取 Cookie）。',
      en: 'CLI is installed. Connect to obtain a browser authorization link.',
    },
    buttons: [
      { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      { label: COPY.check, command: { kind: 'start', operation: 'check' }, variant: 'ghost' },
    ],
    notes,
  }
}

export const name = 'douyin-interest-card-mcp'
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
    const account = new DouyinInterestCardAccount(scope)
    scope.effect(() => () => account.dispose(), 'douyin-interest-card: status account')
    scope.effect(
      () => scope.connectorAccounts.register({
        key: 'douyin-interest-card:local',
        packageName: PACKAGE_NAME,
        source: account,
        copy: {
          title: COPY.title,
          hint: COPY.hint,
          activation: { ...COPY.activation, connect: COPY.connect },
        },
        operations: [
          { kind: 'check', notice: COPY.notice.checked },
          { kind: 'install', notice: COPY.notice.installed },
          { kind: 'connect', notice: COPY.notice.connected },
          { kind: 'sign-out', notice: COPY.notice.signedOut },
          { kind: 'retry' },
        ],
        present: presentAccount,
      }),
      'douyin-interest-card: Plugins page account',
    )
  })
}
