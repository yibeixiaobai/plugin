import { createRequest, BridgeError, ERROR_CODES } from '../protocol.js'
import { resolveBackupPath } from '../safety.js'
import { systemTools } from './system.js'
import { compTools } from './comp.js'
import { layerTools } from './layer.js'
import { footageTools } from './footage.js'
import { animTools } from './anim.js'
import { exprTools } from './expr.js'
import { maskTools } from './mask.js'
import { threeDTools } from './three-d.js'
import { effectTools } from './effect.js'
import { macroTools } from './macro.js'
import { renderTools } from './render.js'

export const TOOL_GROUPS = Object.freeze({
  system: systemTools,
  comp: compTools,
  layer: layerTools,
  footage: footageTools,
  anim: animTools,
  expr: exprTools,
  mask: maskTools,
  threeD: threeDTools,
  effect: effectTools,
  macro: macroTools,
  render: renderTools,
})

export const TOOLS = Object.freeze(Object.values(TOOL_GROUPS).flat())

const TOOL_MAP = new Map(TOOLS.map(tool => [tool.name, tool]))

export function getTool(name) {
  return TOOL_MAP.get(name)
}

export function listTools(options = {}) {
  const { group } = options
  if (!group) return TOOLS
  return TOOL_GROUPS[group] ?? []
}

export function validateToolArgs(tool, args = {}) {
  const schema = tool.inputSchema || {}
  const input = args && typeof args === 'object' ? args : {}
  const required = Array.isArray(schema.required) ? schema.required : []
  for (const field of required) {
    if (input[field] === undefined || input[field] === null || input[field] === '') {
      throw new BridgeError(
        ERROR_CODES.INVALID_PARAMS,
        `Missing required parameter "${field}" for tool "${tool.name}".`,
      )
    }
  }
  return input
}

export async function executeTool(name, args = {}, context = {}) {
  const tool = getTool(name)
  if (!tool) {
    throw new BridgeError(ERROR_CODES.UNKNOWN_ACTION, `Unknown tool: ${name}`)
  }
  const input = validateToolArgs(tool, args)
  const { transport, safety } = context
  if (!transport) {
    throw new BridgeError(ERROR_CODES.AE_UNREACHABLE, 'Transport is not initialized.')
  }

  let guardResult = { allowed: true, warnings: [] }
  if (safety) {
    guardResult = safety.checkToolCall(tool, input)
    if (safety.shouldTriggerBackup(tool)) {
      const backupPath = resolveBackupPath(safety.paths.backupsDir, input.comp || 'autosave')
      try {
        const backupReq = createRequest('backup_project', { path: backupPath }, {
          undoLabel: '',
          timeoutMs: 15000,
        })
        await transport.send(backupReq)
        safety.markBackupDone()
      } catch {
        // Backup best-effort; do not block the primary call
      }
    }
  }

  const req = createRequest(tool.name, input, {
    undoLabel: tool.readOnly ? '' : (input.undoLabel || tool.undoLabel || tool.name),
    timeoutMs: Number.isFinite(input.timeoutMs) ? input.timeoutMs : 30000,
    confirm: Boolean(input.confirm),
  })

  const startedAt = Date.now()
  const response = await transport.send(req)
  const durationMs = Date.now() - startedAt

  if (safety) {
    await safety.logAudit({
      tool: tool.name,
      group: tool.group,
      transport: response.transport,
      ok: response.ok,
      durationMs,
      warnings: guardResult.warnings,
      ...(response.ok ? {} : { errorCode: response.error?.code }),
    })
  }

  if (guardResult.warnings.length > 0 && response.ok) {
    return {
      ...response,
      meta: { ...(response.meta || {}), warnings: guardResult.warnings },
    }
  }
  return response
}
