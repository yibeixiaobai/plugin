import { COPY } from './locales.js'

const SERVER_NAME = "slack"
const CREDENTIAL_KEY = "mcp-client/slack"
const PACKAGE_NAME = "@winkoo-market/slack"
const GUIDANCE = "Tools named `mcp__slack__*` come from the Slack plugin (Slack 插件 in Chinese). If no `mcp__slack__*` tool appears in your tool list, Slack is not connected yet; ask the user to connect it on the Slack plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'slack-mcp'

/** Service required to register the Slack OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Slack Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.slack.com/mcp",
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
      'slack: Plugins page account',
    )
  })
}
