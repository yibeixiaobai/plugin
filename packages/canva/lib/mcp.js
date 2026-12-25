import { COPY } from './locales.js'

const SERVER_NAME = "canva"
const CREDENTIAL_KEY = "mcp-client/canva"
const PACKAGE_NAME = "@winkoo-market/canva"
const GUIDANCE = "Tools named `mcp__canva__*` come from the Canva plugin (Canva 插件 in Chinese). If no `mcp__canva__*` tool appears in your tool list, Canva is not connected yet; ask the user to connect it on the Canva plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'canva-mcp'

/** Service required to register the Canva OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Canva Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.canva.com/mcp",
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
      'canva: Plugins page account',
    )
  })
}
