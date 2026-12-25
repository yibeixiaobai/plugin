import { COPY } from './locales.js'

const SERVER_NAME = "posthog"
const CREDENTIAL_KEY = "mcp-client/posthog"
const PACKAGE_NAME = "@winkoo-market/posthog"
const GUIDANCE = "Tools named `mcp__posthog__*` come from the PostHog plugin (PostHog 插件 in Chinese). If no `mcp__posthog__*` tool appears in your tool list, PostHog is not connected yet; ask the user to connect it on the PostHog plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'posthog-mcp'

/** Service required to register the PostHog OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the PostHog Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.posthog.com/mcp",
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
      'posthog: Plugins page account',
    )
  })
}
