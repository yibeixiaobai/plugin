import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_TIMEOUT_MS,
  getBridgePaths,
  getPythonCommand,
  getResolveApiPaths,
  getTransportMode,
  WORKER_SCRIPT_FILENAME,
} from './config.js'
import { BridgeError, ERROR_CODES } from './protocol.js'

const WORKER_PATH = fileURLToPath(new URL(`../host/${WORKER_SCRIPT_FILENAME}`, import.meta.url))

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export class ResolveDirectTransport {
  constructor(options = {}) {
    this.python = options.python ?? getPythonCommand()
    this.apiPaths = options.apiPaths ?? getResolveApiPaths()
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }

  send(command, params = {}, options = {}) {
    const timeoutMs = options.timeoutMs ?? this.timeoutMs
    const modulesDir = path.join(this.apiPaths.scriptApi, 'Modules')
    const pythonPath = process.env.PYTHONPATH
      ? `${modulesDir}${path.delimiter}${process.env.PYTHONPATH}`
      : modulesDir

    return new Promise((resolve, reject) => {
      const child = spawn(this.python, [WORKER_PATH, '--once'], {
        env: {
          ...process.env,
          RESOLVE_SCRIPT_API: this.apiPaths.scriptApi,
          RESOLVE_SCRIPT_LIB: this.apiPaths.scriptLib,
          PYTHONPATH: pythonPath,
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      })

      let stdout = ''
      let stderr = ''
      let done = false

      const timer = setTimeout(() => {
        if (done) return
        done = true
        child.kill('SIGTERM')
        reject(new BridgeError(ERROR_CODES.TIMEOUT, `Resolve Python bridge timed out after ${timeoutMs}ms`))
      }, timeoutMs)

      child.stdout.on('data', d => { stdout += d.toString('utf8') })
      child.stderr.on('data', d => { stderr += d.toString('utf8') })
      child.on('error', (cause) => {
        if (done) return
        done = true
        clearTimeout(timer)
        reject(new BridgeError(ERROR_CODES.CONNECTION_FAILED, `Failed to spawn Python (${this.python}): ${cause.message}`, { cause }))
      })
      child.on('close', () => {
        if (done) return
        done = true
        clearTimeout(timer)
        const text = stdout.trim()
        if (!text) {
          reject(new BridgeError(ERROR_CODES.CONNECTION_FAILED, stderr.trim() || 'Empty response from Resolve Python bridge'))
          return
        }
        try {
          const parsed = JSON.parse(text)
          if (!parsed.ok) {
            reject(new BridgeError(parsed.code || ERROR_CODES.RESOLVE_ERROR, parsed.error || 'DaVinci Resolve error', { details: parsed }))
            return
          }
          resolve(parsed.result)
        } catch (cause) {
          reject(new BridgeError(ERROR_CODES.RESOLVE_ERROR, `Invalid JSON from Resolve bridge: ${text.slice(0, 300)}`, { cause }))
        }
      })

      child.stdin.write(JSON.stringify({ command, params }))
      child.stdin.end()
    })
  }
}

export class ResolveFileIpcTransport {
  constructor(options = {}) {
    this.paths = options.paths ?? getBridgePaths()
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.pollIntervalMs = options.pollIntervalMs ?? 120
  }

  async isOnline(maxAgeMs = 10_000) {
    try {
      const raw = JSON.parse(await readFile(this.paths.heartbeatFile, 'utf8'))
      const age = Date.now() - Number(raw.ts || 0)
      return { online: age >= 0 && age < maxAgeMs, heartbeat: raw, ageMs: age }
    } catch {
      return { online: false }
    }
  }

  async send(command, params = {}, options = {}) {
    const timeoutMs = options.timeoutMs ?? this.timeoutMs
    await mkdir(this.paths.requestsDir, { recursive: true })
    await mkdir(this.paths.responsesDir, { recursive: true })

    const id = randomUUID()
    const tmpFile = path.join(this.paths.requestsDir, `.${id}.tmp`)
    const reqFile = path.join(this.paths.requestsDir, `${id}.json`)
    const resFile = path.join(this.paths.responsesDir, `${id}.json`)

    await writeFile(tmpFile, JSON.stringify({ id, command, params, ts: Date.now() }), 'utf8')
    await rename(tmpFile, reqFile)

    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      try {
        const raw = await readFile(resFile, 'utf8')
        await unlink(resFile).catch(() => {})
        const parsed = JSON.parse(raw)
        if (!parsed.ok) {
          throw new BridgeError(parsed.code || ERROR_CODES.RESOLVE_ERROR, parsed.error || 'Resolve IPC error', { details: parsed })
        }
        return parsed.result
      } catch (err) {
        if (err instanceof BridgeError) throw err
      }
      await sleep(this.pollIntervalMs)
    }
    await unlink(reqFile).catch(() => {})
    throw new BridgeError(ERROR_CODES.TIMEOUT, `Timed out waiting for Resolve File IPC worker after ${timeoutMs}ms`)
  }
}

export class AdaptiveResolveTransport {
  constructor(options = {}) {
    this.mode = options.mode ?? getTransportMode()
    this.direct = options.direct ?? new ResolveDirectTransport(options)
    this.ipc = options.ipc ?? new ResolveFileIpcTransport(options)
  }

  async probe() {
    if (this.mode === 'ipc') {
      const ipcHealth = await this.ipc.isOnline()
      return { active: ipcHealth.online ? 'ipc' : null, ipc: ipcHealth, direct: { skipped: true } }
    }

    if (this.mode === 'direct') {
      try {
        const res = await this.direct.send('ping', {}, { timeoutMs: 3500 })
        return { active: 'direct', direct: { online: true, info: res }, ipc: { skipped: true } }
      } catch (err) {
        return { active: null, direct: { online: false, error: err.message }, ipc: { skipped: true } }
      }
    }

    // auto mode: prefer Studio direct API, fall back to Fusion File IPC worker
    try {
      const res = await this.direct.send('ping', {}, { timeoutMs: 3500 })
      return { active: 'direct', direct: { online: true, info: res }, ipc: await this.ipc.isOnline() }
    } catch (directErr) {
      const ipcHealth = await this.ipc.isOnline()
      return {
        active: ipcHealth.online ? 'ipc' : null,
        direct: { online: false, error: directErr.message },
        ipc: ipcHealth,
      }
    }
  }

  async send(command, params = {}, options = {}) {
    if (this.mode === 'ipc') return this.ipc.send(command, params, options)
    if (this.mode === 'direct') return this.direct.send(command, params, options)

    const ipcHealth = await this.ipc.isOnline()
    if (ipcHealth.online) return this.ipc.send(command, params, options)
    return this.direct.send(command, params, options)
  }
}
