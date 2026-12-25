# Slack

通过官方 Slack MCP 服务器检索消息、总结频道讨论并协助团队沟通。

## 包含能力

- **1 个按需技能（`slack-skills`）**：`slack-channel-digest`。
- **Slack MCP 服务器（`slack-mcp`）**：通过 Streamable HTTP 注册远程服务器（`https://mcp.slack.com/mcp`），并配置 OAuth（`credentialKey: mcp-client/slack`）。安装后可在 Winkoo 的插件页面点击浏览器 OAuth 授权登录。

## 参考

- 官方文档：https://api.slack.com/mcp
