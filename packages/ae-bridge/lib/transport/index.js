import { getBridgePaths, getTransportMode } from '../config.js'
import { BridgeError, ERROR_CODES } from '../protocol.js'
import { CepHttpTransport } from './cep-http.js'
import { FileIpcTransport } from './file-ipc.js'

export class AdaptiveTransport {
  constructor(options = {}) {
    this.paths = options.paths ?? getBridgePaths()
    this.mode = options.mode ?? getTransportMode()
    this.cep = options.cep ?? new CepHttpTransport({ paths: this.paths, ...options.cepOptions })
    this.ipc = options.ipc ?? new FileIpcTransport({ paths: this.paths, ...options.ipcOptions })
    this.lastActiveTransport = null
  }

  async probe() {
    if (this.mode === 'ipc') {
      const ipcHealth = await this.ipc.checkHealth()
      return { mode: this.mode, active: ipcHealth.ok ? 'ipc' : null, cep: null, ipc: ipcHealth }
    }
    const cepHealth = await this.cep.checkHealth()
    if (this.mode === 'cep') {
      return { mode: this.mode, active: cepHealth.ok ? 'cep' : null, cep: cepHealth, ipc: null }
    }
    const ipcHealth = await this.ipc.checkHealth()
    const active = cepHealth.ok ? 'cep' : ipcHealth.ok ? 'ipc' : null
    return { mode: this.mode, active, cep: cepHealth, ipc: ipcHealth }
  }

  async send(request) {
    if (this.mode === 'ipc') {
      const res = await this.ipc.send(request)
      this.lastActiveTransport = 'ipc'
      return res
    }

    if (this.mode === 'cep') {
      const res = await this.cep.send(request)
      this.lastActiveTransport = 'cep'
      return res
    }

    // auto mode: prefer CEP when healthy, fallback seamlessly to File IPC
    const cepHealth = await this.cep.checkHealth()
    if (cepHealth.ok) {
      try {
        const res = await this.cep.send(request)
        this.lastActiveTransport = 'cep'
        return res
      } catch (error) {
        if (error instanceof BridgeError && (error.code === ERROR_CODES.CEP_UNAVAILABLE || error.code === ERROR_CODES.CEP_AUTH_FAILED)) {
          // Fallback to File IPC only if transport layer failed (not user JSX error)
          const res = await this.ipc.send(request)
          this.lastActiveTransport = 'ipc'
          return { ...res, fallbackFrom: 'cep', fallbackReason: error.code }
        }
        throw error
      }
    }

    const res = await this.ipc.send(request)
    this.lastActiveTransport = 'ipc'
    return res
  }
}

export { CepHttpTransport, FileIpcTransport }
