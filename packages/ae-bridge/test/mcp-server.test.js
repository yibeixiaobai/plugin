import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'

const CLI_PATH = fileURLToPath(new URL('../bin/ae-cli.js', import.meta.url))

test('MCP stdio server responds to initialize and tools/list over JSON-RPC 2.0', async () => {
  const child = spawn(process.execPath, [CLI_PATH, 'mcp'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  const rl = createInterface({ input: child.stdout })
  const replies = []
  const waitForReply = () => new Promise((resolve) => {
    if (replies.length > 0) return resolve(replies.shift())
    rl.once('line', line => resolve(JSON.parse(line)))
  })

  try {
    child.stdin.write(JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
    }) + '\n')

    const initReply = await waitForReply()
    assert.equal(initReply.id, 1)
    assert.equal(initReply.result.serverInfo.name, '@winkoo-market/ae-bridge')

    child.stdin.write(JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
    }) + '\n')

    const listReply = await waitForReply()
    assert.equal(listReply.id, 2)
    assert.equal(listReply.result.tools.length, 58)
    assert.ok(listReply.result.tools.some(t => t.name === 'ping_ae'))
    assert.ok(listReply.result.tools.some(t => t.name === 'capture_frame'))
  } finally {
    rl.close()
    child.kill()
  }
})
