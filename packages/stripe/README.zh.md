# Stripe

通过官方 Stripe MCP 服务器查询客户、支付、订阅数据与官方开发文档。

## 包含能力

- **2 个按需技能（`stripe-skills`）**：`stripe-integration`、`stripe-billing-debug`。
- **Stripe MCP 服务器（`stripe-mcp`）**：通过 Streamable HTTP 注册远程服务器（`https://mcp.stripe.com`），并配置 OAuth（`credentialKey: mcp-client/stripe`）。安装后可在 Winkoo 的插件页面点击浏览器 OAuth 授权登录。

## 参考

- 官方文档：https://docs.stripe.com/mcp
