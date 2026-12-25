import { COPY } from './locales.js'

const SERVER_NAME = "stripe"
const CREDENTIAL_KEY = "mcp-client/stripe"
const PACKAGE_NAME = "@winkoo-market/stripe"
const GUIDANCE = "Tools named `mcp__stripe__*` come from the Stripe plugin (Stripe 插件 in Chinese). If no `mcp__stripe__*` tool appears in your tool list, Stripe is not connected yet; ask the user to connect it on the Stripe plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'stripe-mcp'

/** Service required to register the Stripe OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Stripe Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.stripe.com",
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
      'stripe: Plugins page account',
    )
  })
}
