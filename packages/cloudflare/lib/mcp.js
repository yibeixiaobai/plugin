/** Cordis plugin name. */
export const name = 'cloudflare-mcp'

/** Service required to register the Cloudflare OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Cloudflare Streamable HTTP MCP server with OAuth.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register('cloudflare', {
    transport: 'streamable-http',
    url: 'https://mcp.cloudflare.com/mcp',
    oauth: {
      credentialKey: 'mcp-client/cloudflare',
    },
  })
}
