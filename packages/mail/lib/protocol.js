export const ERROR_CODES = Object.freeze({
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  CONFIRM_REQUIRED: 'CONFIRM_REQUIRED',
  RATE_LIMITED: 'RATE_LIMITED',
  AUTH_FAILED: 'AUTH_FAILED',
  ACCOUNT_NOT_FOUND: 'ACCOUNT_NOT_FOUND',
  ADAPTER_ERROR: 'ADAPTER_ERROR',
  UNSUPPORTED_CAPABILITY: 'UNSUPPORTED_CAPABILITY',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  ATTACHMENT_BLOCKED: 'ATTACHMENT_BLOCKED',
  VAULT_ERROR: 'VAULT_ERROR',
})

export class MailError extends Error {
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'MailError'
    this.code = code || ERROR_CODES.ADAPTER_ERROR
    if (options.details !== undefined) this.details = options.details
    if (options.cause !== undefined) this.cause = options.cause
  }

  toJSON() {
    return {
      error: true,
      code: this.code,
      message: this.message,
      ...(this.details !== undefined ? { details: this.details } : {}),
    }
  }
}

export function isMailError(err) {
  return err instanceof MailError || (err && typeof err === 'object' && typeof err.code === 'string' && err.name === 'MailError')
}

export function normalizeError(err, fallbackCode = ERROR_CODES.ADAPTER_ERROR) {
  if (isMailError(err)) return err
  const message = err?.message || String(err || 'Unknown error')
  return new MailError(fallbackCode, message, { cause: err })
}
