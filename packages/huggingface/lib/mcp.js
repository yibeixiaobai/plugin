import { COPY } from './locales.js'

const SERVER_NAME = "huggingface"
const CREDENTIAL_KEY = "mcp-client/huggingface"
const PACKAGE_NAME = "@winkoo-market/huggingface"
const GUIDANCE = "Tools named `mcp__huggingface__*` come from the Hugging Face plugin (Hugging Face 插件 in Chinese). If no `mcp__huggingface__*` tool appears in your tool list, Hugging Face is not connected yet; ask the user to connect it on the Hugging Face plugin page in Plugins."

/** Cordis plugin name. */
export const name = 'huggingface-mcp'

/** Service required to register the Hugging Face OAuth MCP server. */
export const inject = ['mcpManager']

/**
 * Register the Hugging Face Streamable HTTP MCP server with OAuth, its system prompt guidance,
 * and its Plugins page account entry when `mcpAccounts` is mounted.
 * @param {import('@winkoo/cordis').Context} ctx
 */
export function apply(ctx) {
  ctx.mcpManager.register(SERVER_NAME, {
    transport: 'streamable-http',
    url: "https://huggingface.co/mcp?login",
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
      'huggingface: Plugins page account',
    )
  })
}
