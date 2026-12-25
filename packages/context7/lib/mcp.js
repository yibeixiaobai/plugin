import { COPY } from './locales.js'

const SERVER_NAME = "context7"
const CREDENTIAL_KEY = "mcp-client/context7"
const PACKAGE_NAME = "@winkoo-market/context7"
const GUIDANCE = "Tools named `mcp__context7__*` come from the Context7 plugin (Context7 插件 in Chinese). If no `mcp__context7__*` tool appears in your tool list, Context7 is not connected yet; ask the user to connect it on the Context7 plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'context7-mcp'

/** Service required to register the Context7 OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Context7 Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.context7.com/mcp/oauth",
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
      'context7: Plugins page account',
    )
  })
}
