export const ERROR_CODES = Object.freeze({
  DRAFT_NOT_FOUND: 'DRAFT_NOT_FOUND',
  DRAFT_DIR_MISSING: 'DRAFT_DIR_MISSING',
  PYTHON_ERROR: 'PYTHON_ERROR',
  MISSING_DEPENDENCY: 'MISSING_DEPENDENCY',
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
