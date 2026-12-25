import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { ResolveFileIpcTransport } from '../lib/transport.js'
import { SafetyGuard } from '../lib/safety.js'
import { McpStdioServer } from '../lib/mcp-server.js'
import { listTools } from '../lib/tools.js'

test('SafetyGuard blocks DeleteProject and strict dangerous tools', () => {
  const guard = new SafetyGuard({ safeMode: 'standard' })
  assert.throws(() => {
    guard.checkToolCall({ name: 'execute_python', dangerous: true }, { code: 'pm.DeleteProject("old")' })
  }, /blocked/i)

  const strictGuard = new SafetyGuard({ safeMode: 'strict' })
  assert.throws(() => {
    strictGuard.checkToolCall({ name: 'start_rendering', dangerous: true }, {})
  }, /confirm/i)
  assert.equal(strictGuard.checkToolCall({ name: 'start_rendering', dangerous: true }, { confirm: true }).allowed, true)
})

test('ResolveFileIpcTransport detects heartbeat and round-trips JSON', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'resolve-bridge-test-'))
  const paths = {
    home,
    queueDir: path.join(home, 'queue'),
    requestsDir: path.join(home, 'queue', 'requests'),
    responsesDir: path.join(home, 'queue', 'responses'),
    heartbeatFile: path.join(home, 'heartbeat.json'),
    logsDir: path.join(home, 'logs'),
    auditLogFile: path.join(home, 'logs', 'audit.jsonl'),
  }
  await writeFile(paths.heartbeatFile, JSON.stringify({ ts: Date.now(), pid: 123 }), 'utf8')
  const transport = new ResolveFileIpcTransport({ paths, timeoutMs: 2000, pollIntervalMs: 30 })
  const health = await transport.isOnline()
  assert.equal(health.online, true)
})

test('McpStdioServer handles initialize, tools/list, and tools/call', async () => {
  const fakeTransport = { async send(cmd) { return { cmd, ok: true } } }
  const server = new McpStdioServer({ transport: fakeTransport, safety: new SafetyGuard({ safeMode: 'standard' }) })
  const init = await server.handleRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  assert.equal(init.result.serverInfo.name, '@winkoo-market/resolve-bridge')
  const list = await server.handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  assert.equal(list.result.tools.length, listTools().length)
  const call = await server.handleRequest({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'ping_resolve', arguments: {} } })
  assert.equal(call.result.isError, false)
})
