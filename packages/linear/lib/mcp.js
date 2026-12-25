import { COPY } from './locales.js'

const SERVER_NAME = "linear"
const CREDENTIAL_KEY = "mcp-client/linear"
const PACKAGE_NAME = "@winkoo-market/linear"
const GUIDANCE = "Tools named `mcp__linear__*` come from the Linear plugin (Linear 插件 in Chinese). If no `mcp__linear__*` tool appears in your tool list, Linear is not connected yet; ask the user to connect it on the Linear plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'linear-mcp'

/** Service required to register the Linear OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Linear Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.linear.app/mcp",
    oauth: {
      credentialKey: CREDENTIAL_KEY,
    },
    toolLoading: 'on-demand',
  })
  ctx.inject(['systemPrompt'], (scope) => {
    scope.systemPrompt.section({
      name: SERVER_NAME,
      order: scope.systemPrompt.getSectionOrder('MCP_SERVERS'),
      text: GUIDANCE,
    })
  })
  ctx.inject(['mcpAccounts'], (scope) => {
    scope.effect(
      () => scope.mcpAccounts.register({ server: SERVER_NAME, packageName: PACKAGE_NAME, copy: COPY }),
      'linear: Plugins page account',
    )
  })
}
