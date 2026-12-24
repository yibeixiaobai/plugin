import { randomUUID } from 'node:crypto'

export const PROTOCOL_VERSION = 1

export const ERROR_CODES = Object.freeze({
  UNKNOWN_ACTION: 'UNKNOWN_ACTION',
  INVALID_PARAMS: 'INVALID_PARAMS',
  JSX_ERROR: 'JSX_ERROR',
  TIMEOUT: 'TIMEOUT',
  AE_UNREACHABLE: 'AE_UNREACHABLE',
  CEP_UNAVAILABLE: 'CEP_UNAVAILABLE',
  CEP_AUTH_FAILED: 'CEP_AUTH_FAILED',
  IPC_IO_ERROR: 'IPC_IO_ERROR',
  SAFETY_BLOCKED: 'SAFETY_BLOCKED',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
})

const FRIENDLY_HINTS = Object.freeze({
  [ERROR_CODES.AE_UNREACHABLE]: {
    zh: '未检测到正在运行的 After Effects 或桥接脚本未激活。请先启动 AE，并运行 `ae-cli doctor` 或 `ae-cli setup jsx`。',
    en: 'After Effects or the bridge script is not active. Start AE and run `ae-cli doctor` or `ae-cli setup jsx`.',
  },
  [ERROR_CODES.TIMEOUT]: {
    zh: '等待 AE 响应超时。请检查 AE 是否弹出模态对话框、正在渲染或未开启「允许脚本写入文件和访问网络」。',
    en: 'Timed out waiting for AE. Check for modal dialogs, active renders, or the "Allow Scripts to Write Files and Access Network" preference.',
  },
  [ERROR_CODES.PERMISSION_DENIED]: {
    zh: 'AE 拒绝了文件/网络访问。请在 AE「首选项 → 脚本和表达式」中勾选「允许脚本写入文件和访问网络」。',
    en: 'AE denied file/network access. Enable "Allow Scripts to Write Files and Access Network" in Preferences > Scripting & Expressions.',
  },
  [ERROR_CODES.SAFETY_BLOCKED]: {
    zh: '操作被安全护栏拦截。如确认无误，请传入 `confirm: true` 或调整 `AE_BRIDGE_SAFE_MODE`。',
    en: 'Operation blocked by safety guardrails. Pass `confirm: true` or adjust `AE_BRIDGE_SAFE_MODE`.',
  },
})

export function createRequest(action, params = {}, options = {}) {
  return {
    v: PROTOCOL_VERSION,
    id: options.id ?? randomUUID(),
    action: String(action),
    params: params && typeof params === 'object' ? params : {},
    undoLabel: options.undoLabel ?? String(action),
    timeoutMs: Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 30000,
    confirm: Boolean(options.confirm),
    createdAt: Date.now(),
  }
}

export function normalizeResponse(raw, fallbackId) {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      id: fallbackId,
      error: {
        code: ERROR_CODES.IPC_IO_ERROR,
        message: 'Invalid empty response from AE bridge',
      },
    }
  }
  if (raw.ok === true) {
    return {
      ok: true,
      id: raw.id ?? fallbackId,
      data: raw.data ?? null,
      meta: raw.meta ?? {},
    }
  }
  const err = raw.error && typeof raw.error === 'object'
    ? raw.error
    : { code: ERROR_CODES.JSX_ERROR, message: String(raw.error || 'Unknown error') }
  const code = err.code || ERROR_CODES.JSX_ERROR
  const hint = err.hint || FRIENDLY_HINTS[code]
  return {
    ok: false,
    id: raw.id ?? fallbackId,
    error: {
      code,
      message: String(err.message || 'AE operation failed'),
      ...(err.line !== undefined && err.line !== null ? { line: err.line } : {}),
      ...(err.source ? { source: err.source } : {}),
      ...(hint ? { hint } : {}),
    },
  }
}

export class BridgeError extends Error {
  constructor(code, message, extra = {}) {
    super(message)
    this.name = 'BridgeError'
    this.code = code
    this.line = extra.line
    this.hint = extra.hint || FRIENDLY_HINTS[code]
    this.details = extra.details
  }

  toJSON() {
    return {
      ok: false,
      error: {
        code: this.code,
        message: this.message,
        ...(this.line !== undefined ? { line: this.line } : {}),
        ...(this.hint ? { hint: this.hint } : {}),
        ...(this.details !== undefined ? { details: this.details } : {}),
      },
    }
  }
}
