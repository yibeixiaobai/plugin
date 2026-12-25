# Sentry

通过官方 Sentry MCP 服务器检索线上报错、调用栈与性能问题，加速根因定位。

## 包含能力

- **2 个按需技能（`sentry-skills`）**：`sentry-error-triage`、`sentry-root-cause`。
- **Sentry MCP 服务器（`sentry-mcp`）**：通过 Streamable HTTP 注册远程服务器（`https://mcp.sentry.dev/mcp`），并配置 OAuth（`credentialKey: mcp-client/sentry`）。安装后可在 Winkoo 的插件页面点击浏览器 OAuth 授权登录。

## 参考

- 官方文档：https://docs.sentry.io/product/sentry-mcp/
