export const ERROR_CODES = Object.freeze({
  CONNECTION_FAILED: 'CONNECTION_FAILED',
  TIMEOUT: 'TIMEOUT',
  BAD_RESPONSE: 'BAD_RESPONSE',
  BLENDER_ERROR: 'BLENDER_ERROR',
  UNKNOWN_TOOL: 'UNKNOWN_TOOL',
  INVALID_ARGS: 'INVALID_ARGS',
  SAFETY_BLOCKED: 'SAFETY_BLOCKED',
})

export class BridgeError extends Error {
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'BridgeError'
    this.code = code
    this.details = options.details
    this.cause = options.cause
  }

  toJSON() {
    return {
      ok: false,
      error: {
        code: this.code,
        message: this.message,
        ...(this.details === undefined ? {} : { details: this.details }),
      },
    }
  }
}

export function formatSuccess(data, meta = {}) {
  return {
    ok: true,
    data,
    ...(Object.keys(meta).length === 0 ? {} : { meta }),
  }
}
