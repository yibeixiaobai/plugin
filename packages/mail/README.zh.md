# 邮件 (`@winkoo-market/mail`)

在 Winkoo 的 **设置 → 邮件** 中直接添加和管理多个邮箱，并按操作逐项设置权限。

## 特性

- **常见邮箱一键添加**：内置 Gmail、Outlook、QQ 邮箱、网易 163、126、iCloud、飞书邮箱、企业微信、阿里云及其他邮箱预设，选中后只需填写邮箱地址与授权码/专用密码。
- **精细化三态权限**：按「读取权限」「写入和删除权限」「整理与规则」「后台与安全操作」四大分组展示，每项支持 **允许 / 请求 / 禁止**；未添加权限项显示「需要获得更多访问权限」与 **添加** 按钮。
- **简洁安全保护**：一键暂停所有发送与修改、自动隐藏验证码和密码、本地仅保存邮件标题以加快搜索。
- **隐私安全**：密码与授权码仅写入系统钥匙串或加密凭据库，绝不以明文显示。

## 命令行（可选）

```bash
mail-cli add
mail-cli list
mail-cli test [accountId]
mail-cli permissions show [accountId]
mail-cli permissions set <accountId> send ask
mail-cli permissions lock on
mail-cli cache status
mail-cli audit --limit 30
mail-cli doctor
```
