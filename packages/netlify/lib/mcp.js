import { COPY } from './locales.js'

const SERVER_NAME = "netlify"
const CREDENTIAL_KEY = "mcp-client/netlify"
const PACKAGE_NAME = "@winkoo-market/netlify"
const GUIDANCE = "Tools named `mcp__netlify__*` come from the Netlify plugin (Netlify 插件 in Chinese). If no `mcp__netlify__*` tool appears in your tool list, Netlify is not connected yet; ask the user to connect it on the Netlify plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'netlify-mcp'

/** Service required to register the Netlify OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Netlify Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.netlify.com/mcp",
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
      'netlify: Plugins page account',
    )
  })
}
