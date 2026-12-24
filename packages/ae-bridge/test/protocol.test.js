import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequest, normalizeResponse, ERROR_CODES } from '../lib/protocol.js'
import { TOOLS, TOOL_GROUPS, getTool, validateToolArgs } from '../lib/tools/index.js'

const JSX_DIR = fileURLToPath(new URL('../jsx/', import.meta.url))

test('tool registry contains 58 unique, valid tools across 11 groups', () => {
  assert.equal(Object.keys(TOOL_GROUPS).length, 11)
  assert.equal(TOOLS.length, 58)
  const seen = new Set()
  for (const tool of TOOLS) {
    assert.ok(tool.name && typeof tool.name === 'string')
    assert.ok(!seen.has(tool.name), `Duplicate tool: ${tool.name}`)
    seen.add(tool.name)
    assert.ok(tool.group && TOOL_GROUPS[tool.group])
    assert.ok(tool.description && tool.description.length > 5)
    assert.equal(tool.inputSchema?.type, 'object')
  }
})

test('validateToolArgs enforces required parameters', () => {
  const createComp = getTool('create_comp')
  assert.ok(createComp)
  assert.throws(
    () => validateToolArgs(createComp, {}),
    err => err.code === ERROR_CODES.INVALID_PARAMS,
  )
  const validated = validateToolArgs(createComp, { name: 'Main' })
  assert.equal(validated.name, 'Main')
})

test('createRequest and normalizeResponse conform to protocol envelope', () => {
  const req = createRequest('ping_ae', {}, { id: 'abc-123' })
  assert.equal(req.v, 1)
  assert.equal(req.id, 'abc-123')
  assert.equal(req.action, 'ping_ae')

  const okRes = normalizeResponse({ ok: true, id: 'abc-123', data: { pong: true } }, 'fallback')
  assert.equal(okRes.ok, true)
  assert.deepEqual(okRes.data, { pong: true })

  const errRes = normalizeResponse({ ok: false, error: { code: ERROR_CODES.TIMEOUT, message: 'slow' } }, 'fallback')
  assert.equal(errRes.ok, false)
  assert.equal(errRes.id, 'fallback')
  assert.ok(errRes.error.hint?.zh)
})

test('JSX scripts avoid modern ES6+ syntax (strict ES3 check)', async () => {
  const files = ['ae-bridge-core.jsx', 'ae-bridge-startup.jsx', 'ae-bridge-panel.jsx']
  for (const file of files) {
    const raw = await readFile(path.join(JSX_DIR, file), 'utf8')
    const noComments = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
    assert.doesNotMatch(noComments, /\b(const|let)\s+/, `${file} contains const/let`)
    assert.doesNotMatch(noComments, /=>/, `${file} contains arrow function`)
    assert.doesNotMatch(noComments, /`/, `${file} contains template literal`)
  }
})
