const SERVER_NAME = "playwright"
const GUIDANCE = "Tools named `mcp__playwright__*` come from the Playwright plugin (Playwright 插件 in Chinese)."

/** Cordis plugin name. */
export const name = 'playwright-mcp'

/** Service required to register the Playwright stdio MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Playwright local stdio MCP server and its system prompt guidance.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'stdio',
    command: "npx",
    args: ["-y","@playwright/mcp@latest"],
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
