import test from 'node:test'
import assert from 'node:assert/strict'
import { SafetyGuard, formatBackupFilename } from '../lib/safety.js'
import { getTool } from '../lib/tools/index.js'
import { ERROR_CODES } from '../lib/protocol.js'

test('SafetyGuard blocks destructive execute_jsx calls in standard mode without confirm', () => {
  const guard = new SafetyGuard({ safeMode: 'standard', autoBackup: false })
  const tool = getTool('execute_jsx')
  assert.throws(
    () => guard.checkToolCall(tool, { code: 'system.callSystem("ls")' }),
    err => err.code === ERROR_CODES.SAFETY_BLOCKED,
  )
  const allowed = guard.checkToolCall(tool, { code: 'system.callSystem("ls")', confirm: true })
  assert.equal(allowed.allowed, true)
  assert.ok(allowed.warnings.length > 0)
})

test('SafetyGuard blocks all dangerous tools in strict mode without confirm', () => {
  const guard = new SafetyGuard({ safeMode: 'strict', autoBackup: false })
  const delComp = getTool('delete_comp')
  assert.throws(
    () => guard.checkToolCall(delComp, { comp: 'Test' }),
    err => err.code === ERROR_CODES.SAFETY_BLOCKED,
  )
  const ok = guard.checkToolCall(delComp, { comp: 'Test', confirm: true })
  assert.equal(ok.allowed, true)
})

test('SafetyGuard unrestricted mode allows dangerous tools directly', () => {
  const guard = new SafetyGuard({ safeMode: 'unrestricted', autoBackup: false })
  const delLayer = getTool('delete_layer')
  const ok = guard.checkToolCall(delLayer, { layer: 'Solid 1' })
  assert.equal(ok.allowed, true)
})

test('formatBackupFilename sanitizes names and appends .aep', () => {
  const name = formatBackupFilename('My Comp / 01', new Date('2026-12-24T12:00:00.000Z'))
  assert.ok(name.startsWith('My_Comp_01_2026-12-24T12-00-00'))
  assert.ok(name.endsWith('.aep'))
})
