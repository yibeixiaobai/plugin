import net from 'node:net'
import { getSocketConfig } from './config.js'
import { BridgeError, ERROR_CODES } from './protocol.js'

/**
 * JSON-over-TCP client compatible with `ahujasid/mcp-for-blender` (`blender-mcp`)
 * protocol: sends `{"type": "<command>", "params": {...}}` and reads a single JSON
 * response `{"status": "success"|"error", "result": ..., "message": ...}`.
 */
export class BlenderSocketTransport {
  constructor(options = {}) {
    const cfg = getSocketConfig()
    this.host = options.host ?? cfg.host
    this.port = options.port ?? cfg.port
    this.timeoutMs = options.timeoutMs ?? cfg.timeoutMs
  }

  send(type, params = {}, options = {}) {
    const timeoutMs = options.timeoutMs ?? this.timeoutMs
    const payload = JSON.stringify({ type, params })

    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port })
      const chunks = []
      let settled = false

      const finish = (err, value) => {
        if (settled) return
        settled = true
        socket.destroy()
        if (err) reject(err)
        else resolve(value)
      }

      socket.setTimeout(timeoutMs)

      socket.on('connect', () => {
        socket.write(payload)
      })

      socket.on('data', (chunk) => {
        chunks.push(chunk)
        const text = Buffer.concat(chunks).toString('utf8')
        try {
          const parsed = JSON.parse(text)
          if (parsed && typeof parsed === 'object') {
            if (parsed.status === 'error') {
              finish(new BridgeError(ERROR_CODES.BLENDER_ERROR, parsed.message || `Blender command "${type}" failed`, { details: parsed }))
              return
            }
            finish(null, parsed.result !== undefined ? parsed.result : parsed)
          }
        } catch {
          // Wait for remaining chunks
        }
      })

      socket.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8').trim()
        if (!text) {
          finish(new BridgeError(ERROR_CODES.BAD_RESPONSE, 'Empty response from Blender socket'))
          return
        }
        try {
          const parsed = JSON.parse(text)
          if (parsed.status === 'error') {
            finish(new BridgeError(ERROR_CODES.BLENDER_ERROR, parsed.message || `Blender command "${type}" failed`, { details: parsed }))
            return
          }
          finish(null, parsed.result !== undefined ? parsed.result : parsed)
        } catch (cause) {
          finish(new BridgeError(ERROR_CODES.BAD_RESPONSE, 'Invalid JSON response from Blender socket', { cause, details: { raw: text.slice(0, 500) } }))
        }
      })

      socket.on('timeout', () => {
        finish(new BridgeError(ERROR_CODES.TIMEOUT, `Timed out waiting for Blender (${this.host}:${this.port}) after ${timeoutMs}ms`))
      })

      socket.on('error', (cause) => {
        finish(new BridgeError(
          ERROR_CODES.CONNECTION_FAILED,
          `Could not connect to Blender Add-on at ${this.host}:${this.port}. Start Blender and enable "Blender Bridge (MCP)".`,
          { cause },
        ))
      })
    })
  }

  async probe(timeoutMs = 1500) {
    try {
      const info = await this.send('get_scene_info', {}, { timeoutMs })
      return { connected: true, host: this.host, port: this.port, scene: info }
    } catch (error) {
      return { connected: false, host: this.host, port: this.port, error: error.message }
    }
  }
}
