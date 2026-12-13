# GitHub

在 Winkoo 中查看仓库、审查 Pull Request、处理评审意见、分诊 Issue 以及排查 GitHub Actions CI 失败。

## 包含能力

- **GitHub MCP 服务器（`github-mcp`）**：通过 Streamable HTTP 与浏览器 OAuth 连接 `https://api.githubcopilot.com/mcp/`，支持在插件详情页直接授权登录与退出。
- **4 个工作流技能（`github-skills`）**：
  - `gh-address-comments`：拉取当前分支关联 PR 的评审意见与行内批注并逐条处理。
  - `gh-fix-ci`：排查失败的 GitHub Actions 检查与日志并给出修复方案。
  - `github-pr-review`：审查 PR 代码变更、检查状态与讨论上下文。
  - `github-issue-triage`：检索、归类并总结 GitHub Issue。
