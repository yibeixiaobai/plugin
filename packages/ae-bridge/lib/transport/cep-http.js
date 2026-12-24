import { readFile } from 'node:fs/promises'
import { DEFAULT_CEP_HEALTH_TIMEOUT_MS, getBridgePaths } from '../config.js'
import { BridgeError, ERROR_CODES, normalizeResponse } from '../protocol.js'

export class CepHttpTransport {
  constructor(options = {}) {
    this.name = 'cep'
    this.paths = options.paths ?? getBridgePaths()
    this.healthTimeoutMs = options.healthTimeoutMs ?? DEFAULT_CEP_HEALTH_TIMEOUT_MS
    this.endpointOverride = options.endpoint
  }

  async readEndpoint() {
    if (this.endpointOverride) return this.endpointOverride
    try {
      const raw = await readFile(this.paths.cepEndpointFile, 'utf8')
      const data = JSON.parse(raw)
      if (!data || !data.port) return null
      return {
        host: data.host || '127.0.0.1',
        port: Number(data.port),
        token: data.token || '',
        pid: data.pid,
        version: data.version,
      }
    } catch {
      return null
    }
  }

  async checkHealth() {
    const endpoint = await this.readEndpoint()
    if (!endpoint) {
      return { ok: false, transport: this.name, reason: 'endpoint-missing' }
    }
    const url = `http://${endpoint.host}:${endpoint.port}/health`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.healthTimeoutMs)
    try {
      const headers = endpoint.token ? { Authorization: `Bearer ${endpoint.token}` } : {}
      const res = await fetch(url, { method: 'GET', headers, signal: controller.signal })
      if (res.status === 401 || res.status === 403) {
        return { ok: false, transport: this.name, reason: 'auth-failed', status: res.status }
      }
      if (!res.ok) {
        return { ok: false, transport: this.name, reason: `http-${res.status}`, status: res.status }
      }
      const data = await res.json().catch(() => ({}))
      return { ok: true, transport: this.name, endpoint: { host: endpoint.host, port: endpoint.port }, data }
    } catch (error) {
      return { ok: false, transport: this.name, reason: error?.name === 'AbortError' ? 'timeout' : 'unreachable' }
    } finally {
      clearTimeout(timer)
    }
  }

  async send(request) {
    const endpoint = await this.readEndpoint()
    if (!endpoint) {
      throw new BridgeError(ERROR_CODES.CEP_UNAVAILABLE, 'CEP endpoint file not found.')
    }
    const url = `http://${endpoint.host}:${endpoint.port}/execute`
    const controller = new AbortController()
    const timeoutMs = request.timeoutMs || 30000
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(endpoint.token ? { Authorization: `Bearer ${endpoint.token}` } : {}),
        },
        body: JSON.stringify(request),
        signal: controller.signal,
      })
      if (res.status === 401 || res.status === 403) {
        throw new BridgeError(ERROR_CODES.CEP_AUTH_FAILED, 'CEP bridge rejected authentication token.')
      }
      if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new BridgeError(ERROR_CODES.CEP_UNAVAILABLE, `CEP bridge HTTP ${res.status}: ${text}`)
      }
      const parsed = await res.json()
      const normalized = normalizeResponse(parsed, request.id)
      return { ...normalized, transport: this.name }
    } catch (error) {
      if (error instanceof BridgeError) throw error
      if (error?.name === 'AbortError') {
        throw new BridgeError(
          ERROR_CODES.TIMEOUT,
          `CEP request "${request.action}" timed out after ${timeoutMs}ms.`,
        )
      }
      throw new BridgeError(
        ERROR_CODES.CEP_UNAVAILABLE,
        `CEP bridge unreachable: ${error?.message || error}`,
      )
    } finally {
      clearTimeout(timer)
    }
  }
}
