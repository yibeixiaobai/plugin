const SERVER_NAME = "feishu"
const GUIDANCE = "Tools named `mcp__feishu__*` come from the Feishu / Lark plugin (飞书 / Lark 插件 in Chinese). Configure credential(s) FEISHU_APP_ID, FEISHU_APP_SECRET in Winkoo Credentials/Settings if tools are not connected yet."

/** Cordis plugin name. */
export const name = 'feishu-mcp'

/** Service required to register the Feishu / Lark stdio MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Feishu / Lark local stdio MCP server and its system prompt guidance.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'stdio',
    command: "npx",
    args: ["-y","@larksuiteoapi/lark-mcp","mcp"],
    env: {
        "APP_ID": "${credential:FEISHU_APP_ID}",
        "APP_SECRET": "${credential:FEISHU_APP_SECRET}"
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
}
