import { COPY } from './locales.js'

const SERVER_NAME = "vercel"
const CREDENTIAL_KEY = "mcp-client/vercel"
const PACKAGE_NAME = "@winkoo-market/vercel"
const GUIDANCE = "Tools named `mcp__vercel__*` come from the Vercel plugin (Vercel 插件 in Chinese). If no `mcp__vercel__*` tool appears in your tool list, Vercel is not connected yet; ask the user to connect it on the Vercel plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'vercel-mcp'

/** Service required to register the Vercel OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Vercel Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.vercel.com",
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
      'vercel: Plugins page account',
    )
  })
}
