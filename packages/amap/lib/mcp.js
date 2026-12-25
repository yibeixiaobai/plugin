const SERVER_NAME = "amap"
const GUIDANCE = "Tools named `mcp__amap__*` come from the AMap (Gaode) plugin (高德地图 插件 in Chinese). Configure credential(s) AMAP_MAPS_API_KEY in Winkoo Credentials/Settings if tools are not connected yet."

/** Cordis plugin name. */
export const name = 'amap-mcp'

/** Service required to register the AMap (Gaode) MCP server. */
export const inject = ['mcpManager']

/**
 * Register the AMap (Gaode) Streamable HTTP MCP server using credential template expansion.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://mcp.amap.com/mcp?key=${credential:AMAP_MAPS_API_KEY}",
    toolLoading: 'on-demand',
  })
  ctx.inject(['systemPrompt'], (scope) => {
    scope.systemPrompt.section({
      name: SERVER_NAME,
      order: scope.systemPrompt.getSectionOrder('MCP_SERVERS'),
      text: GUIDANCE,
    })
  })
}
