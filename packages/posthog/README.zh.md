# PostHog

通过官方 PostHog MCP 服务器分析产品漏斗、趋势、功能开关与 HogQL 查询。

## 包含能力

- **1 个按需技能（`posthog-skills`）**：`posthog-analytics`。
- **PostHog MCP 服务器（`posthog-mcp`）**：通过 Streamable HTTP 注册远程服务器（`https://mcp.posthog.com/mcp`），并配置 OAuth（`credentialKey: mcp-client/posthog`）。安装后可在 Winkoo 的插件页面点击浏览器 OAuth 授权登录。

## 参考

- 官方文档：https://posthog.com/docs/model-context-protocol
