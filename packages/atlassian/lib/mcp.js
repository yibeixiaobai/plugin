import { COPY } from './locales.js'

const SERVER_NAME = "atlassian"
const CREDENTIAL_KEY = "mcp-client/atlassian"
const PACKAGE_NAME = "@winkoo-market/atlassian"
const GUIDANCE = "Tools named `mcp__atlassian__*` come from the Atlassian plugin (Atlassian (Jira / Confluence) 插件 in Chinese). If no `mcp__atlassian__*` tool appears in your tool list, Atlassian is not connected yet; ask the user to connect it on the Atlassian plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'atlassian-mcp'

/** Service required to register the Atlassian OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Atlassian Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.atlassian.com/v2/mcp",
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
      'atlassian: Plugins page account',
    )
  })
}
