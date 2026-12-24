import { createInterface } from 'node:readline'
import { executeTool, listTools } from './tools/index.js'
import { AdaptiveTransport } from './transport/index.js'
import { SafetyGuard } from './safety.js'

const SERVER_INFO = Object.freeze({
  name: '@winkoo-market/ae-bridge',
  version: '1.0.0',
})

const SUPPORTED_PROTOCOL_VERSION = '2024-11-05'

export class McpStdioServer {
  constructor(options = {}) {
    this.input = options.input ?? process.stdin
    this.output = options.output ?? process.stdout
    this.transport = options.transport ?? new AdaptiveTransport()
    this.safety = options.safety ?? new SafetyGuard()
  }

  writeMessage(msg) {
    this.output.write(JSON.stringify(msg) + '\n')
  }

  async handleRequest(message) {
    if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0') {
      return {
        jsonrpc: '2.0',
        id: message?.id ?? null,
        error: { code: -32600, message: 'Invalid Request' },
      }
    }

    const { id, method, params } = message

    // Notifications have no id and expect no response
    if (id === undefined || id === null) {
      return null
    }

    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: params?.protocolVersion || SUPPORTED_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: SERVER_INFO,
          },
        }
      }

      if (method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} }
      }

      if (method === 'tools/list') {
        const tools = listTools().map(tool => ({
          name: tool.name,
          description: `[${tool.group}] ${tool.description}${tool.dangerous ? ' (dangerous)' : ''}`,
          inputSchema: tool.inputSchema || { type: 'object', properties: {} },
        }))
        return {
          jsonrpc: '2.0',
          id,
          result: { tools },
        }
      }

      if (method === 'tools/call') {
        const toolName = params?.name
        const toolArgs = params?.arguments ?? {}
        try {
          const response = await executeTool(toolName, toolArgs, {
            transport: this.transport,
            safety: this.safety,
          })
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(response, null, 2) }],
              isError: response.ok !== true,
            },
          }
        } catch (error) {
          const payload = typeof error?.toJSON === 'function'
            ? error.toJSON()
            : { ok: false, error: { code: error?.code || 'INTERNAL_ERROR', message: String(error?.message || error) } }
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
              isError: true,
            },
          }
        }
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      }
    } catch (error) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: String(error?.message || error) },
      }
    }
  }

  start() {
    const rl = createInterface({ input: this.input, crlfDelay: Infinity })
    rl.on('line', async (line) => {
      const trimmed = line.trim()
      if (!trimmed) return
      let parsed
      try {
        parsed = JSON.parse(trimmed)
      } catch {
        this.writeMessage({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' },
        })
        return
      }
      const reply = await this.handleRequest(parsed)
      if (reply) this.writeMessage(reply)
    })
    return rl
  }
}

export function startMcpStdioServer(options = {}) {
  const server = new McpStdioServer(options)
  server.start()
  return server
}
