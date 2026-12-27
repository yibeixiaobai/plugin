import { CREATOR_HOST, TIMEOUTS_MS } from './config.js'
import { resolveCliBinary, runCliJson, spawnCommand } from './cli.js'
import { installInterestCardCli } from './installer.js'

export function isValidCreatorAuthUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' && parsed.hostname === CREATOR_HOST
  } catch {
    return false
  }
}

export function extractAuthUrlFromResult(data) {
  if (!data || typeof data !== 'object') return null
  const candidates = [data.authorizationUrl, data.authUrl, data.url, data.link]
  for (const item of candidates) {
    if (isValidCreatorAuthUrl(item)) return item
  }
  if (typeof data.userMessage === 'string') {
    const match = data.userMessage.match(/https:\/\/creator\.douyin\.com\/[^\s)\]>]+/)
    if (match && isValidCreatorAuthUrl(match[0])) return match[0]
  }
  return null
}

function normalizeLoginResponse(res, mode) {
  if (!res || typeof res !== 'object') {
    return {
      ok: false,
      error: { code: 'LOGIN_ERROR', message: 'Empty response from interest-card-cli login.' },
    }
  }

  if (!res.ok) {
    const code = res.error?.code || 'LOGIN_FAILED'
    if (mode === 'qr' && (code === 'BROWSER_LAUNCH_FAILED' || code === 'PASSPORT_QR_INIT_TIMEOUT')) {
      return {
        ...res,
        error: {
          ...res.error,
          hint: 'QR login failed to initialize on this machine. Fall back to link authorization with mode="link".',
        },
      }
    }
    return res
  }

  const data = res.data && typeof res.data === 'object' ? res.data : {}
  const status = data.status || 'authorized'

  if (status === 'awaiting_authorization') {
    const authorizationUrl = extractAuthUrlFromResult(data)
    return {
      ok: true,
      data: {
        ...data,
        status: 'awaiting_authorization',
        authorizationUrl,
        guidance: 'MUST send data.userMessage verbatim in the final reply so the full https://creator.douyin.com/ link is preserved. Do not summarize or paraphrase it.',
      },
      meta: res.meta,
    }
  }

  if (status === 'awaiting_scan') {
    return {
      ok: true,
      data: {
        ...data,
        status: 'awaiting_scan',
        guidance: 'Send the PNG image at data.qrImagePath and state data.expiresAtText in Chinese. Do not render ASCII QR art.',
      },
      meta: res.meta,
    }
  }

  return {
    ok: true,
    data: {
      ...data,
      status: 'authorized',
    },
    meta: res.meta,
  }
}

export class AuthCoordinator {
  constructor(options = {}) {
    this.runner = options.runner ?? spawnCommand
    this.inFlightLogin = null
    this.lastCommand = options.command ?? null
  }

  async resolveCommand() {
    if (this.lastCommand) return this.lastCommand
    const cli = await resolveCliBinary(this.runner)
    if (cli.found) {
      this.lastCommand = cli.command
      return cli.command
    }
    return null
  }

  async startLogin(options = {}) {
    const mode = options.mode === 'qr' ? 'qr' : 'link'
    const autoInstall = options.autoInstall !== false
    if (this.inFlightLogin) return this.inFlightLogin

    const task = (async () => {
      let command = options.command ?? await this.resolveCommand()
      let installedCli = null

      if (!command) {
        if (!autoInstall) {
          return {
            ok: false,
            error: {
              code: 'CLI_NOT_FOUND',
              message: 'interest-card-cli is not installed yet.',
              hint: 'Call install_interest_card_cli first.',
            },
          }
        }
        const installRes = await installInterestCardCli({
          runner: this.runner,
          channel: options.channel,
          signal: options.signal,
        })
        if (!installRes.ok) {
          return installRes
        }
        installedCli = {
          version: installRes.data?.cli?.version || null,
          entrySkill: installRes.data?.entrySkill || null,
          agents: installRes.data?.skills?.agents || null,
        }
        command = await this.resolveCommand()
        if (!command) {
          return {
            ok: false,
            error: {
              code: 'CLI_NOT_FOUND_AFTER_INSTALL',
              message: 'interest-card-cli was installed but could not be located on PATH or npm global prefix.',
              hint: 'Restart the app or shell so PATH refreshes, then retry login.',
            },
            data: { installedCli },
          }
        }
      }

      const args = mode === 'qr' ? ['login', '--qr', '--json'] : ['login', '--json']
      const res = await runCliJson(args, {
        runner: this.runner,
        command,
        timeoutMs: options.timeoutMs ?? TIMEOUTS_MS.login,
        signal: options.signal,
      })
      const normalized = normalizeLoginResponse(res, mode)
      if (installedCli && normalized.ok && normalized.data && typeof normalized.data === 'object') {
        return {
          ...normalized,
          data: {
            ...normalized.data,
            installedCli,
          },
        }
      }
      return normalized
    })()

    this.inFlightLogin = task
    try {
      return await task
    } finally {
      this.inFlightLogin = null
    }
  }

  async pollLogin(options = {}) {
    return this.startLogin({ ...options, mode: 'link' })
  }

  async waitForAuthorization(options = {}) {
    const command = options.command ?? await this.resolveCommand()
    if (!command) {
      return {
        ok: false,
        error: {
          code: 'CLI_NOT_FOUND',
          message: 'interest-card-cli is not installed yet.',
        },
      }
    }
    const res = await runCliJson(['login', '--wait', '--link-sent', '--json'], {
      runner: this.runner,
      command,
      timeoutMs: options.timeoutMs ?? TIMEOUTS_MS.loginWait,
      signal: options.signal,
    })
    return normalizeLoginResponse(res, 'link')
  }
}
