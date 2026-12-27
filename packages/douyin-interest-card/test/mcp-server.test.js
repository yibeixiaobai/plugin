import test from 'node:test'
import assert from 'node:assert/strict'
import { McpStdioServer } from '../lib/mcp-server.js'

test('McpStdioServer handles initialize, tools/list, and tools/call', async () => {
  const mockRunner = async (cmd, args) => {
    if (args[0] === '--version') {
      return { exitCode: 0, stdout: '0.3.0-beta.1\n', stderr: '', spawnError: null, timedOut: false, aborted: false }
    }
    if (args[0] === 'list') {
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          ok: true,
          data: {
            projects: [
              { id: 'c1', name: '测试卡', url: 'https://creator.douyin.com/c1', updatedAtText: '刚刚' },
            ],
          },
        }),
        stderr: '',
        spawnError: null,
        timedOut: false,
        aborted: false,
      }
    }
    return { exitCode: 1, stdout: '', stderr: `unexpected ${cmd} ${args.join(' ')}`, spawnError: null, timedOut: false, aborted: false }
  }

  const server = new McpStdioServer({ runner: mockRunner })

  const init = await server.handleRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  assert.equal(init.result.serverInfo.name, '@winkoo-market/douyin-interest-card')

  const list = await server.handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  const toolNames = list.result.tools.map(t => t.name)
  assert.ok(toolNames.includes('check_interest_card_env'))
  assert.ok(toolNames.includes('install_interest_card_cli'))
  assert.ok(toolNames.includes('start_interest_card_login'))
  assert.ok(toolNames.includes('list_interest_cards'))

  const call = await server.handleRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'list_interest_cards', arguments: {} },
  })
  assert.equal(call.result.isError, false)
  const payload = JSON.parse(call.result.content[0].text)
  assert.equal(payload.ok, true)
  assert.equal(payload.data.markdownList, '1. [测试卡](https://creator.douyin.com/c1)（刚刚）')
})
