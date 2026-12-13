import { randomUUID } from 'node:crypto'
import { COPY } from './locales.js'

const SERVER_NAME = 'github'
const CREDENTIAL_REF = 'GITHUB_MCP_TOKEN'
const PACKAGE_NAME = '@winkoo-market/github'
const CLIENT_ID = '178c6fc778ccc68e1d6a'
const DEVICE_CODE_URL = 'https://github.com/login/device/code'
const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token'
const DEVICE_SCOPE = 'repo,read:org,read:user'
const GUIDANCE = 'Tools named `mcp__github__*` come from the GitHub plugin (GitHub 插件 in Chinese).'
  + ' If no `mcp__github__*` tool appears in your tool list, GitHub is not connected yet; ask the user to connect it on the GitHub plugin page in Plugins.'

function devicePromptText(userCode) {
  return {
    zh: `已打开 GitHub 授权页面。请在浏览器中输入验证码 ${userCode} 并确认授权。`,
    en: `GitHub authorization page opened. Enter code ${userCode} in your browser and confirm.`,
    ja: `GitHub の認可ページを開きました。ブラウザでコード ${userCode} を入力して確定してください。`,
    es: `Página de autorización de GitHub abierta. Ingrese el código ${userCode} en su navegador y confirme.`,
    fr: `Page d’autorisation GitHub ouverte. Saisissez le code ${userCode} dans votre navigateur et confirmez.`,
    de: `GitHub-Autorisierungsseite geöffnet. Geben Sie den Code ${userCode} im Browser ein und bestätigen Sie.`,
    ru: `Страница авторизации GitHub открыта. Введите код ${userCode} в браузере и подтвердите.`,
    pt: `Página de autorização do GitHub aberta. Digite o código ${userCode} no navegador e confirme.`,
  }
}

class GitHubDeviceAccount {
  constructor(ctx) {
    this.ctx = ctx
    this.listeners = new Set()
    this.active = undefined
    this.finished = undefined
    this.disposed = false
  }

  dispose() {
    this.disposed = true
    if (this.active !== undefined) {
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
    if (this.active !== undefined) {
      return {
        account: { server, userCode: this.active.userCode },
        operation: {
          id: this.active.id,
          kind: 'connect',
          phase: 'waiting-browser',
          cancellable: true,
          authorizationUrl: this.active.verificationUri,
        },
      }
    }
    return {
      account: { server },
      ...this.finished === undefined ? {} : { result: this.finished },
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

  refresh() {
    this.emit()
  }

  async start(kind) {
    if (kind === 'sign-out') {
      const credentials = this.ctx.get('credentials')
      if (credentials !== undefined) await credentials.unset(CREDENTIAL_REF)
      const id = randomUUID()
      this.finished = { id, kind, outcome: 'succeeded' }
      this.emit()
      return id
    }
    if (kind === 'retry') {
      await this.ctx.mcpManager.restart(SERVER_NAME)
      const id = randomUUID()
      this.finished = { id, kind, outcome: 'succeeded' }
      this.emit()
      return id
    }
    if (this.active !== undefined) return this.active.id

    this.finished = undefined
    const res = await fetch(DEVICE_CODE_URL, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ client_id: CLIENT_ID, scope: DEVICE_SCOPE }).toString(),
    })
    if (!res.ok) throw new Error(`GitHub device code request failed: HTTP ${res.status}`)
    const data = await res.json()
    if (!data.device_code || !data.user_code || !data.verification_uri) {
      throw new Error('GitHub device code response missing required fields')
    }

    const id = randomUUID()
    const abort = new AbortController()
    this.active = {
      id,
      abort,
      userCode: data.user_code,
      verificationUri: data.verification_uri,
    }
    this.emit()
    void this.pollToken(id, data.device_code, Number(data.interval || 5), Number(data.expires_in || 900), abort.signal)
    return id
  }

  async cancel(id) {
    if (this.active?.id !== id) return
    this.active.abort.abort()
    this.active = undefined
    this.finished = { id, kind: 'connect', outcome: 'cancelled' }
    this.emit()
  }

  async pollToken(id, deviceCode, intervalSec, expiresInSec, signal) {
    let waitMs = Math.max(5, intervalSec) * 1000
    const deadline = Date.now() + expiresInSec * 1000
    while (!this.disposed && !signal.aborted && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, waitMs))
      if (this.disposed || signal.aborted) return
      try {
        const res = await fetch(ACCESS_TOKEN_URL, {
          method: 'POST',
          signal,
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            client_id: CLIENT_ID,
            device_code: deviceCode,
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          }).toString(),
        })
        const body = await res.json()
        if (body.access_token) {
          const credentials = this.ctx.get('credentials')
          if (credentials === undefined) throw new Error('credentials service unavailable')
          await credentials.set(CREDENTIAL_REF, body.access_token)
          if (this.active?.id === id) {
            this.active = undefined
            this.finished = { id, kind: 'connect', outcome: 'succeeded' }
            this.emit()
          }
          return
        }
        if (body.error === 'authorization_pending') continue
        if (body.error === 'slow_down') {
          waitMs += 5000
          continue
        }
        throw new Error(body.error_description || body.error || 'GitHub authorization failed')
      } catch (error) {
        if (signal.aborted || this.disposed) return
        if (this.active?.id === id) {
          this.active = undefined
          this.finished = { id, kind: 'connect', outcome: 'failed' }
          this.emit()
        }
        return
      }
    }
    if (!this.disposed && !signal.aborted && this.active?.id === id) {
      this.active = undefined
      this.finished = { id, kind: 'connect', outcome: 'failed' }
      this.emit()
    }
  }
}

function presentGitHubAccount(view) {
  const { account, operation } = view
  if (operation !== undefined && account?.userCode !== undefined) {
    return {
      phase: 'connecting',
      status: { zh: '等待浏览器授权', en: 'Waiting for browser' },
      badge: { zh: '连接中', en: 'Connecting' },
      detail: devicePromptText(account.userCode),
      buttons: [
        { label: { zh: '打开授权页面', en: 'Open browser' }, command: { kind: 'open' }, variant: 'primary' },
        { label: { zh: '取消', en: 'Cancel' }, command: { kind: 'cancel' }, variant: 'ghost' },
      ],
      notes: [],
    }
  }
  const server = account?.server
  if (server === undefined) {
    return { phase: 'checking', status: { zh: '检查中', en: 'Checking' }, buttons: [], notes: [] }
  }
  const state = server.status.state
  if (state === 'connected') {
    return {
      phase: 'connected',
      status: { zh: '已连接', en: 'Connected' },
      badge: { zh: '已连接', en: 'Connected' },
      detail: COPY.detail.connected,
      buttons: [
        { label: { zh: '重新连接', en: 'Reconnect' }, command: { kind: 'start', operation: 'connect' } },
        {
          label: { zh: '退出登录', en: 'Sign out' },
          command: { kind: 'start', operation: 'sign-out' },
          variant: 'ghost',
          confirm: {
            title: COPY.signOut.title,
            body: COPY.signOut.body,
            confirmLabel: { zh: '退出登录', en: 'Sign out' },
          },
        },
      ],
      notes: [],
    }
  }
  if (state === 'connecting' || state === 'reconnecting') {
    return {
      phase: 'connecting',
      status: { zh: '连接中', en: 'Connecting' },
      badge: { zh: '连接中', en: 'Connecting' },
      detail: COPY.detail.connecting,
      buttons: [],
      notes: [],
    }
  }
  if (state === 'waiting-credentials') {
    return {
      phase: 'disconnected',
      status: { zh: '未连接', en: 'Not connected' },
      badge: { zh: '未连接', en: 'Not connected' },
      detail: COPY.detail.disconnected,
      buttons: [
        { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      ],
      notes: [],
    }
  }
  return {
    phase: 'unavailable',
    status: { zh: '不可用', en: 'Unavailable' },
    badge: { zh: '不可用', en: 'Unavailable' },
    detail: COPY.detail.disconnected,
    buttons: [
      { label: COPY.connect, command: { kind: 'start', operation: 'connect' }, variant: 'primary' },
      { label: { zh: '重试', en: 'Retry' }, command: { kind: 'start', operation: 'retry' }, variant: 'ghost' },
    ],
    notes: [],
  }
}

/** Cordis plugin name. */
export const name = 'github-mcp'

/** Service required to register the GitHub MCP server. */
export const inject = ['mcpManager']

/**
 * Register the GitHub Streamable HTTP MCP server using a credential-backed Bearer token,
 * Device Flow browser authorization via `connectorAccounts`, and `systemPrompt` guidance.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: 'https://api.githubcopilot.com/mcp/',
    headers: {
      Authorization: `Bearer \${credential:${CREDENTIAL_REF}}`,
    },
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
    const account = new GitHubDeviceAccount(scope)
    scope.effect(() => () => account.dispose(), 'github: device account')
    scope.effect(
      () => scope.connectorAccounts.register({
        key: 'github:device',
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
          { kind: 'connect', notice: COPY.notice.connected },
          { kind: 'sign-out', notice: COPY.notice.signedOut },
          { kind: 'retry' },
        ],
        present: presentGitHubAccount,
      }),
      'github: Plugins page account',
    )
  })
}
