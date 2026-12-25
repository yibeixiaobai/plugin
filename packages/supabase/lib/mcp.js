import { COPY } from './locales.js'

const SERVER_NAME = "supabase"
const CREDENTIAL_KEY = "mcp-client/supabase"
const PACKAGE_NAME = "@winkoo-market/supabase"
const GUIDANCE = "Tools named `mcp__supabase__*` come from the Supabase plugin (Supabase 插件 in Chinese). If no `mcp__supabase__*` tool appears in your tool list, Supabase is not connected yet; ask the user to connect it on the Supabase plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'supabase-mcp'

/** Service required to register the Supabase OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Supabase Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.supabase.com/mcp",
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
      'supabase: Plugins page account',
    )
  })
}
