import { COPY } from './locales.js'

const SERVER_NAME = "notion"
const CREDENTIAL_KEY = "mcp-client/notion"
const PACKAGE_NAME = "@winkoo-market/notion"
const GUIDANCE = "Tools named `mcp__notion__*` come from the Notion plugin (Notion 插件 in Chinese). If no `mcp__notion__*` tool appears in your tool list, Notion is not connected yet; ask the user to connect it on the Notion plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'notion-mcp'

/** Service required to register the Notion OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Notion Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.notion.com/mcp",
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
      'notion: Plugins page account',
    )
  })
}
