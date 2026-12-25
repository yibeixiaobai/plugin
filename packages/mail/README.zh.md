# @winkoo-market/mail（全能邮箱与权限中心）

面向 Winkoo 的生产级多邮箱管理插件，内置 **Gmail REST API / Microsoft Graph API / 通用 IMAP+SMTP** 双栈适配器、**三层精细化权限引擎**、**分级加密凭据库**、**本地 Web 管理台**、**交互式 CLI 向导**与 **AI 防提示词注入护栏**。

## 核心特性

- **双栈协议适配**：原生支持 Gmail REST API v1、Microsoft Graph API v1.0 与通用 IMAP/SMTP（`imapflow` + `nodemailer` + `mailparser`）。
- **14+ 主流邮箱预设**：自动识别域名（Gmail、Outlook/M365、QQ、163、126、Yeah、iCloud、Fastmail、飞书、企业微信、阿里云、Yahoo、Zoho、新浪及自定义 IMAP/SMTP），附带授权码指引。
- **三层精细化权限控制**：
  1. **Layer 1 全局策略上限**：一键全局只读熔断、单封最大收件人、全局每小时发信上限、禁止域名、危险附件拦截、默认敏感信息脱敏。
  2. **Layer 2 单账户能力矩阵**：19 项独立能力开关 + 4 档一键预设（只读 / **草稿助手默认** / 标准协作 / 完全控制）。
  3. **Layer 3 动作级护栏**：文件夹允许/屏蔽范围、收件人/域名通配符白黑名单、确认策略预览、滑动窗口限流与无正文审计日志。
- **分级凭据存储**：优先使用 Winkoo `credentials` 服务 → 系统钥匙串（Keychain / libsecret）→ 自动降级为本地 `AES-256-GCM` 加密 Vault（`0o600`），配置文件零明文。
- **本地 Web 管理台**：仅监听 `127.0.0.1` 随机端口 + 一次性 Token + `HttpOnly; SameSite=Strict` Cookie + Host/Origin 校验 + 闲置自动退出。
- **AI 安全防护**：所有邮件正文返回 MCP 时均包裹 `<untrusted_email_content>` 边界、剥离隐藏 HTML 注入内容、默认脱敏验证码与 API Key。

## 快速使用

```bash
mail-cli dashboard                        # 启动本地可视化管理台
mail-cli add                              # 交互式添加邮箱向导
mail-cli list                             # 查看账户与权限预设
mail-cli test [accountId]                 # 测试连接
mail-cli permissions lock on              # 开启全局只读熔断
mail-cli permissions preset <id> standard # 切换账户权限预设
mail-cli cache status                     # 查看本地元数据索引状态
mail-cli audit --limit 30                 # 查看审计日志
mail-cli doctor                           # 运行健康诊断
```

## OAuth2 PKCE 配置（可选）

仓库不内置任何厂商密钥。如需使用 Gmail / Microsoft Graph OAuth2，可在本地环境变量或管理台中配置自有 Desktop Client ID：

- `WINKOO_MAIL_GMAIL_CLIENT_ID` / `WINKOO_MAIL_GMAIL_CLIENT_SECRET`
- `WINKOO_MAIL_MS_CLIENT_ID` / `WINKOO_MAIL_MS_CLIENT_SECRET` / `WINKOO_MAIL_MS_TENANT`

## 测试

```bash
cd packages/mail
npm install
npm test
```
