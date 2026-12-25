import { COPY } from './locales.js'

const SERVER_NAME = "sentry"
const CREDENTIAL_KEY = "mcp-client/sentry"
const PACKAGE_NAME = "@winkoo-market/sentry"
const GUIDANCE = "Tools named `mcp__sentry__*` come from the Sentry plugin (Sentry 插件 in Chinese). If no `mcp__sentry__*` tool appears in your tool list, Sentry is not connected yet; ask the user to connect it on the Sentry plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'sentry-mcp'

/** Service required to register the Sentry OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Sentry Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.sentry.dev/mcp",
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
      'sentry: Plugins page account',
    )
  })
}
