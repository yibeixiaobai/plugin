import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { BlenderSocketTransport } from '../lib/transport.js'
import { SafetyGuard } from '../lib/safety.js'
import { McpStdioServer } from '../lib/mcp-server.js'
import { listTools } from '../lib/tools.js'

test('SafetyGuard blocks destructive Python in standard mode', () => {
  const guard = new SafetyGuard({ safeMode: 'standard' })
  assert.throws(() => {
    guard.checkToolCall({ name: 'execute_python', dangerous: true }, { code: 'import os; os.system("rm -rf /")' })
  }, /blocked/i)
  const ok = guard.checkToolCall({ name: 'execute_python', dangerous: true }, { code: 'import os; os.system("echo hi")', confirm: true })
  assert.equal(ok.allowed, true)
})

test('BlenderSocketTransport speaks mcp-for-blender JSON-over-TCP protocol', async () => {
  const server = net.createServer((socket) => {
    socket.on('data', (buf) => {
      const req = JSON.parse(buf.toString('utf8'))
      assert.equal(req.type, 'ping')
      socket.write(JSON.stringify({ status: 'success', result: { pong: true, scene: 'Scene' } }))
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  try {
    const transport = new BlenderSocketTransport({ host: '127.0.0.1', port, timeoutMs: 2000 })
    const res = await transport.send('ping')
    assert.deepEqual(res, { pong: true, scene: 'Scene' })
  } finally {
    server.close()
  }
})

test('McpStdioServer handles initialize, tools/list, and tools/call', async () => {
  const fakeTransport = {
    async send(cmd) {
      return { cmd, ok: true }
    },
  }
  const server = new McpStdioServer({ transport: fakeTransport, safety: new SafetyGuard({ safeMode: 'standard' }) })
  const init = await server.handleRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  assert.equal(init.result.serverInfo.name, '@winkoo-market/blender-bridge')

  const list = await server.handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  assert.equal(list.result.tools.length, listTools().length)

  const call = await server.handleRequest({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'ping_blender', arguments: {} } })
  assert.equal(call.result.isError, false)
  const parsed = JSON.parse(call.result.content[0].text)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.data.cmd, 'ping')
})
