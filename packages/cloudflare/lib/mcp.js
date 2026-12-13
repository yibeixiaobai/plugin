import { COPY } from './locales.js'

const SERVER_NAME = 'cloudflare'
const CREDENTIAL_KEY = 'mcp-client/cloudflare'
const PACKAGE_NAME = '@winkoo-market/cloudflare'
const GUIDANCE = 'Tools named `mcp__cloudflare__*` come from the Cloudflare plugin (Cloudflare 插件 in Chinese).'
  + ' If no `mcp__cloudflare__*` tool appears in your tool list, Cloudflare is not connected yet; ask the user to connect it on the Cloudflare plugin page in Plugins.'

/** Cordis plugin name. */
export const name = 'cloudflare-mcp'

/** Service required to register the Cloudflare OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Cloudflare Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: 'https://mcp.cloudflare.com/mcp',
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
      'cloudflare: Plugins page account',
    )
  })
}
