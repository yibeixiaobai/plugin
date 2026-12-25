import crypto from 'node:crypto'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { DEFAULT_DASHBOARD_IDLE_MS } from './config.js'
import { MailService } from './mail-service.js'
import { CAPABILITY_KEYS, CAPABILITY_PRESETS } from './permissions.js'
import { PROVIDER_PRESETS, detectPresetByEmail } from './presets.js'
import { detectVaultBackend } from './vault.js'
import { startPkceLoopbackFlow } from './oauth.js'
import { normalizeError } from './protocol.js'

const UI_INDEX_PATH = fileURLToPath(new URL('./ui/index.html', import.meta.url))
const COOKIE_NAME = 'winkoo_mail_session'

function parseCookies(cookieHeader = '') {
  const out = {}
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim())
  }
  return out
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(JSON.stringify(data))
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) throw new Error('Request body too large')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function isAllowedHost(hostHeader, port) {
  if (!hostHeader) return false
  const allowed = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`])
  return allowed.has(hostHeader.toLowerCase())
}

function isAllowedOrigin(originHeader, port) {
  if (!originHeader) return true
  try {
    const u = new URL(originHeader)
    return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && String(u.port) === String(port)
  } catch {
    return false
  }
}

export async function startDashboardServer(options = {}) {
  const service = options.service || new MailService(options)
  const sessionToken = options.token || crypto.randomBytes(24).toString('hex')
  const idleMs = options.idleMs ?? DEFAULT_DASHBOARD_IDLE_MS
  const html = await readFile(UI_INDEX_PATH, 'utf8')
  const pendingOAuth = new Map()

  let serverPort = 0
  let idleTimer = null

  const touchIdle = () => {
    if (!idleMs || idleMs <= 0) return
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      server.close()
    }, idleMs)
    idleTimer.unref?.()
  }

  const checkAuth = (req) => {
    const headerToken = req.headers['x-mail-token']
    if (headerToken && headerToken === sessionToken) return true
    const cookies = parseCookies(req.headers.cookie)
    if (cookies[COOKIE_NAME] && cookies[COOKIE_NAME] === sessionToken) return true
    return false
  }

  const server = http.createServer(async (req, res) => {
    touchIdle()
    if (!isAllowedHost(req.headers.host, serverPort)) {
      return sendJson(res, 403, { error: 'Forbidden Host header' })
    }
    if (!isAllowedOrigin(req.headers.origin, serverPort)) {
      return sendJson(res, 403, { error: 'Forbidden Origin header' })
    }

    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${serverPort}`)
    const pathname = reqUrl.pathname
    const method = req.method || 'GET'

    // Serve UI shell with one-time token exchange via ?token=...
    if (method === 'GET' && pathname === '/') {
      const qToken = reqUrl.searchParams.get('token')
      if (qToken && qToken === sessionToken) {
        res.writeHead(302, {
          Location: '/',
          'Set-Cookie': `${COOKIE_NAME}=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Strict; Path=/`,
          'Cache-Control': 'no-store',
        })
        return res.end()
      }
      if (!checkAuth(req)) {
        res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' })
        return res.end('<h2>Unauthorized</h2><p>Open the dashboard using the one-time link from Winkoo or <code>mail-cli dashboard</code>.</p>')
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
      })
      return res.end(html)
    }

    if (!pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Not found' })
    }

    if (!checkAuth(req)) {
      return sendJson(res, 401, { error: 'Unauthorized: missing or invalid session token' })
    }

    try {
      // Meta & Presets
      if (method === 'GET' && pathname === '/api/meta') {
        const [summary, policy, backend, indexStats] = await Promise.all([
          service.listAccountsSummary(),
          service.permissions.load(),
          detectVaultBackend(),
          service.index.getStats(),
        ])
        return sendJson(res, 200, {
          nodeVersion: process.version,
          vaultBackend: backend,
          index: indexStats,
          presets: PROVIDER_PRESETS,
          capabilityKeys: CAPABILITY_KEYS,
          capabilityPresets: CAPABILITY_PRESETS,
          policy,
          ...summary,
        })
      }

      if (method === 'GET' && pathname === '/api/presets/detect') {
        const email = reqUrl.searchParams.get('email') || ''
        return sendJson(res, 200, { preset: detectPresetByEmail(email) })
      }

      // Accounts CRUD
      if (method === 'GET' && pathname === '/api/accounts') {
        return sendJson(res, 200, await service.listAccountsSummary())
      }

      if (method === 'POST' && pathname === '/api/accounts') {
        const body = await readJsonBody(req)
        const { secret, permissionPreset, ...input } = body
        const account = await service.accounts.addAccount(input, secret ?? null)
        await service.permissions.applyPreset(account.id, permissionPreset || 'draft')
        await service.audit.log({ actor: 'web', accountId: account.id, tool: 'dashboard.add_account', decision: 'allow', outcome: 'ok' })
        return sendJson(res, 201, { account })
      }

      const acctMatch = pathname.match(/^\/api\/accounts\/([^/]+)$/)
      if (acctMatch) {
        const id = decodeURIComponent(acctMatch[1])
        if (method === 'PATCH') {
          const body = await readJsonBody(req)
          const { secret, ...patch } = body
          const account = await service.accounts.updateAccount(id, patch, secret)
          return sendJson(res, 200, { account })
        }
        if (method === 'DELETE') {
          const ok = await service.accounts.removeAccount(id)
          await service.audit.log({ actor: 'web', accountId: id, tool: 'dashboard.remove_account', decision: 'allow', outcome: ok ? 'ok' : 'not_found' })
          return sendJson(res, ok ? 200 : 404, { ok })
        }
      }

      const testMatch = pathname.match(/^\/api\/accounts\/([^/]+)\/test$/)
      if (method === 'POST' && testMatch) {
        const id = decodeURIComponent(testMatch[1])
        const result = await service.testConnection(id)
        return sendJson(res, 200, result)
      }

      // OAuth2 PKCE start
      if (method === 'POST' && pathname === '/api/oauth/start') {
        const body = await readJsonBody(req)
        const flow = await startPkceLoopbackFlow({
          provider: body.provider,
          clientConfig: {
            clientId: body.clientId,
            clientSecret: body.clientSecret,
            tenant: body.tenant,
          },
          loginHint: body.email,
        })
        const flowId = crypto.randomBytes(8).toString('hex')
        pendingOAuth.set(flowId, flow)
        flow.waitForToken()
          .then(async (tokens) => {
            if (body.accountId) {
              const acct = await service.accounts.getAccount(body.accountId)
              await service.accounts.setSecret(acct, tokens)
            } else if (body.email) {
              const acct = await service.accounts.addAccount({
                email: body.email,
                displayName: body.displayName,
                adapter: body.provider,
                authMode: 'oauth2',
              }, tokens)
              await service.permissions.applyPreset(acct.id, body.permissionPreset || 'draft')
            }
          })
          .catch(() => {})
          .finally(() => pendingOAuth.delete(flowId))
        return sendJson(res, 200, { flowId, authorizeUrl: flow.authorizeUrl })
      }

      // Permissions
      if (method === 'GET' && pathname === '/api/permissions') {
        return sendJson(res, 200, await service.permissions.load())
      }

      if (method === 'PATCH' && pathname === '/api/permissions/global') {
        const patch = await readJsonBody(req)
        const updated = await service.permissions.updateGlobal(patch)
        await service.audit.log({ actor: 'web', tool: 'dashboard.update_global_policy', decision: 'allow', outcome: 'ok' })
        return sendJson(res, 200, updated)
      }

      const permMatch = pathname.match(/^\/api\/permissions\/accounts\/([^/]+)$/)
      if (permMatch) {
        const id = decodeURIComponent(permMatch[1])
        if (method === 'PUT') {
          const body = await readJsonBody(req)
          const updated = body.presetOnly
            ? await service.permissions.applyPreset(id, body.preset)
            : await service.permissions.updateAccountPolicy(id, body)
          await service.audit.log({ actor: 'web', accountId: id, tool: 'dashboard.update_account_policy', decision: 'allow', outcome: 'ok' })
          return sendJson(res, 200, { policy: updated })
        }
      }

      // Templates
      if (method === 'GET' && pathname === '/api/templates') {
        return sendJson(res, 200, { items: await service.listTemplates() })
      }
      if (method === 'POST' && pathname === '/api/templates') {
        const body = await readJsonBody(req)
        return sendJson(res, 201, { item: await service.saveTemplate(body) })
      }
      const tplMatch = pathname.match(/^\/api\/templates\/([^/]+)$/)
      if (method === 'DELETE' && tplMatch) {
        const ok = await service.deleteTemplate(decodeURIComponent(tplMatch[1]))
        return sendJson(res, 200, { ok })
      }

      // Cache
      if (method === 'GET' && pathname === '/api/cache') {
        return sendJson(res, 200, await service.index.getStats())
      }
      if (method === 'DELETE' && pathname === '/api/cache') {
        return sendJson(res, 200, await service.index.clear())
      }

      // Audit logs
      if (method === 'GET' && pathname === '/api/audit') {
        const accountId = reqUrl.searchParams.get('accountId') || undefined
        const decision = reqUrl.searchParams.get('decision') || undefined
        const limit = Number(reqUrl.searchParams.get('limit') || 50)
        return sendJson(res, 200, { items: await service.audit.query({ accountId, decision, limit }) })
      }

      return sendJson(res, 404, { error: `Unknown endpoint: ${method} ${pathname}` })
    } catch (rawErr) {
      const err = normalizeError(rawErr)
      return sendJson(res, 400, err.toJSON())
    }
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  serverPort = server.address().port
  touchIdle()

  const url = `http://127.0.0.1:${serverPort}/?token=${encodeURIComponent(sessionToken)}`
  return {
    port: serverPort,
    token: sessionToken,
    url,
    close: async () => {
      if (idleTimer) clearTimeout(idleTimer)
      for (const flow of pendingOAuth.values()) flow.cancel()
      pendingOAuth.clear()
      await new Promise(resolve => server.close(() => resolve()))
    },
  }
}
