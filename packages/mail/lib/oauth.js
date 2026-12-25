import crypto from 'node:crypto'
import http from 'node:http'
import { getOAuthClientDefaults } from './config.js'
import { ERROR_CODES, MailError } from './protocol.js'

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.settings.basic',
].join(' ')

const MS_SCOPES = [
  'offline_access',
  'User.Read',
  'Mail.ReadWrite',
  'Mail.Send',
].join(' ')

function base64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function generatePkcePair() {
  const verifier = base64Url(crypto.randomBytes(32))
  const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

export function resolveOAuthConfig(provider, overrides = {}) {
  const defaults = getOAuthClientDefaults(provider)
  const clientId = overrides.clientId || defaults.clientId
  const clientSecret = overrides.clientSecret || defaults.clientSecret
  const tenant = overrides.tenant || defaults.tenant || 'common'

  if (!clientId) {
    throw new MailError(
      ERROR_CODES.VALIDATION_ERROR,
      `Missing OAuth2 clientId for "${provider}". Provide it in the dashboard or set ${provider === 'gmail' ? 'WINKOO_MAIL_GMAIL_CLIENT_ID' : 'WINKOO_MAIL_MS_CLIENT_ID'}.`,
    )
  }

  if (provider === 'gmail') {
    return {
      provider: 'gmail',
      clientId,
      clientSecret,
      authUrl: GOOGLE_AUTH_URL,
      tokenUrl: GOOGLE_TOKEN_URL,
      scope: overrides.scope || GOOGLE_SCOPES,
    }
  }
  if (provider === 'graph') {
    return {
      provider: 'graph',
      clientId,
      clientSecret,
      tenant,
      authUrl: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize`,
      tokenUrl: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
      scope: overrides.scope || MS_SCOPES,
    }
  }
  throw new MailError(ERROR_CODES.VALIDATION_ERROR, `Unsupported OAuth2 provider: ${provider}`)
}

export function buildAuthorizeUrl({ cfg, redirectUri, state, challenge, loginHint }) {
  const url = new URL(cfg.authUrl)
  url.searchParams.set('client_id', cfg.clientId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('scope', cfg.scope)
  url.searchParams.set('state', state)
  url.searchParams.set('code_challenge', challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  if (cfg.provider === 'gmail') {
    url.searchParams.set('access_type', 'offline')
    url.searchParams.set('prompt', 'consent')
  }
  if (loginHint) url.searchParams.set('login_hint', loginHint)
  return url.toString()
}

export async function exchangeCodeForTokens({ cfg, code, redirectUri, verifier, fetchImpl = fetch }) {
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  })
  if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret)

  const res = await fetchImpl(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.access_token) {
    throw new MailError(
      ERROR_CODES.AUTH_FAILED,
      `OAuth2 token exchange failed: ${data.error_description || data.error || `HTTP ${res.status}`}`,
    )
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    scope: data.scope || cfg.scope,
    tokenType: data.token_type || 'Bearer',
    clientId: cfg.clientId,
    tenant: cfg.tenant,
  }
}

export async function refreshAccessToken({ provider, token, clientConfig = {}, fetchImpl = fetch }) {
  if (!token?.refreshToken) {
    throw new MailError(ERROR_CODES.AUTH_FAILED, 'Missing refresh token; please re-authorize this account.')
  }
  const cfg = resolveOAuthConfig(provider, {
    clientId: token.clientId || clientConfig.clientId,
    clientSecret: clientConfig.clientSecret,
    tenant: token.tenant || clientConfig.tenant,
  })
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    grant_type: 'refresh_token',
    refresh_token: token.refreshToken,
  })
  if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret)

  const res = await fetchImpl(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.access_token) {
    throw new MailError(
      ERROR_CODES.AUTH_FAILED,
      `OAuth2 token refresh failed: ${data.error_description || data.error || `HTTP ${res.status}`}`,
    )
  }
  return {
    ...token,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || token.refreshToken,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    scope: data.scope || token.scope,
  }
}

export async function startPkceLoopbackFlow({ provider, clientConfig = {}, loginHint, timeoutMs = 180000 }) {
  const cfg = resolveOAuthConfig(provider, clientConfig)
  const { verifier, challenge } = generatePkcePair()
  const state = base64Url(crypto.randomBytes(16))

  let resolveResult
  let rejectResult
  const resultPromise = new Promise((resolve, reject) => {
    resolveResult = resolve
    rejectResult = reject
  })

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
    if (reqUrl.pathname !== '/callback') {
      res.writeHead(404)
      res.end('Not found')
      return
    }
    const err = reqUrl.searchParams.get('error')
    const returnedState = reqUrl.searchParams.get('state')
    const code = reqUrl.searchParams.get('code')

    if (err || returnedState !== state || !code) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<h2>Authorization failed</h2><p>You may close this window.</p>')
      rejectResult(new MailError(ERROR_CODES.AUTH_FAILED, err || 'Invalid OAuth callback state or missing code'))
      server.close()
      return
    }

    try {
      const address = server.address()
      const redirectUri = `http://127.0.0.1:${address.port}/callback`
      const tokens = await exchangeCodeForTokens({ cfg, code, redirectUri, verifier })
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<h2>Authorization successful</h2><p>You can close this tab and return to Winkoo Mail.</p>')
      resolveResult(tokens)
    } catch (exchangeErr) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<h2>Token exchange failed</h2><p>Please check Winkoo Mail.</p>')
      rejectResult(exchangeErr)
    } finally {
      server.close()
    }
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  const port = server.address().port
  const redirectUri = `http://127.0.0.1:${port}/callback`
  const authorizeUrl = buildAuthorizeUrl({ cfg, redirectUri, state, challenge, loginHint })

  const timer = setTimeout(() => {
    server.close()
    rejectResult(new MailError(ERROR_CODES.AUTH_FAILED, 'OAuth2 authorization timed out.'))
  }, timeoutMs)
  timer.unref?.()

  resultPromise.finally(() => clearTimeout(timer)).catch(() => {})

  return {
    authorizeUrl,
    waitForToken: () => resultPromise,
    cancel: () => {
      clearTimeout(timer)
      server.close()
      rejectResult(new MailError(ERROR_CODES.AUTH_FAILED, 'OAuth2 authorization cancelled.'))
    },
  }
}
