import { COPY } from './locales.js'

const SERVER_NAME = "neon"
const CREDENTIAL_KEY = "mcp-client/neon"
const PACKAGE_NAME = "@winkoo-market/neon"
const GUIDANCE = "Tools named `mcp__neon__*` come from the Neon plugin (Neon 插件 in Chinese). If no `mcp__neon__*` tool appears in your tool list, Neon is not connected yet; ask the user to connect it on the Neon plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'neon-mcp'

/** Service required to register the Neon OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Neon Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.neon.tech/mcp",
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
      'neon: Plugins page account',
    )
  })
}
