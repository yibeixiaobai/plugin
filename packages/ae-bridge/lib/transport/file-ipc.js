import { mkdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_IPC_POLL_MS, getBridgePaths } from '../config.js'
import { BridgeError, ERROR_CODES, normalizeResponse } from '../protocol.js'

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export class FileIpcTransport {
  constructor(options = {}) {
    this.name = 'ipc'
    this.paths = options.paths ?? getBridgePaths()
    this.pollMs = options.pollMs ?? DEFAULT_IPC_POLL_MS
  }

  async ensureDirs() {
    await mkdir(this.paths.requestsDir, { recursive: true })
    await mkdir(this.paths.responsesDir, { recursive: true })
  }

  async readHeartbeat() {
    try {
      const raw = await readFile(this.paths.heartbeatFile, 'utf8')
      const data = JSON.parse(raw)
      const ageMs = typeof data.ts === 'number' ? Math.max(0, Date.now() - data.ts) : undefined
      return { exists: true, alive: ageMs !== undefined ? ageMs < 10000 : false, ageMs, data }
    } catch {
      return { exists: false, alive: false }
    }
  }

  async checkHealth() {
    const hb = await this.readHeartbeat()
    return {
      ok: hb.alive,
      transport: this.name,
      heartbeat: hb,
    }
  }

  async send(request) {
    await this.ensureDirs()
    const id = request.id
    const tmpPath = path.join(this.paths.requestsDir, `req_${id}.tmp`)
    const reqPath = path.join(this.paths.requestsDir, `req_${id}.json`)
    const resPath = path.join(this.paths.responsesDir, `res_${id}.json`)

    try {
      const payload = JSON.stringify(request)
      await writeFile(tmpPath, payload, 'utf8')
      await rename(tmpPath, reqPath)
    } catch (error) {
      await rm(tmpPath, { force: true }).catch(() => {})
      throw new BridgeError(
        ERROR_CODES.IPC_IO_ERROR,
        `Failed to write IPC request: ${error?.message || error}`,
      )
    }

    const deadline = Date.now() + (request.timeoutMs || 30000)
    while (Date.now() < deadline) {
      try {
        const info = await stat(resPath)
        if (info.isFile() && info.size > 0) {
          const rawText = await readFile(resPath, 'utf8')
          await unlink(resPath).catch(() => {})
          let parsed
          try {
            parsed = JSON.parse(rawText)
          } catch (parseErr) {
            throw new BridgeError(
              ERROR_CODES.IPC_IO_ERROR,
              `Malformed JSON response from AE: ${parseErr?.message || parseErr}`,
            )
          }
          const normalized = normalizeResponse(parsed, id)
          return { ...normalized, transport: this.name }
        }
      } catch (error) {
        if (error instanceof BridgeError) throw error
        if (error && error.code !== 'ENOENT') {
          throw new BridgeError(
            ERROR_CODES.IPC_IO_ERROR,
            `Failed reading IPC response: ${error.message}`,
          )
        }
      }
      await sleep(this.pollMs)
    }

    await unlink(reqPath).catch(() => {})
    await unlink(resPath).catch(() => {})
    throw new BridgeError(
      ERROR_CODES.TIMEOUT,
      `After Effects did not respond to "${request.action}" within ${request.timeoutMs || 30000}ms via File IPC.`,
      { details: { id, action: request.action, ipcDir: this.paths.ipcDir } },
    )
  }
}
