---
name: douyin-interest-card-onboarding
description: Guide installation, Douyin Creator Center authorization, dynamic entrySkill reading, and project listing/pulling for @open-dy/interest-card-cli.
---

# 抖音兴趣卡 CLI 安装与协作引导

当用户要安装、登录或使用抖音兴趣卡 CLI 时，严格按以下 4 步执行（优先调用 `mcp__douyin-interest-card__*` 工具）。

## 第 1 步：一键安装并登录抖音创作者中心

1. 直接调用 `start_interest_card_login`（默认 `mode: "link"`、`autoInstall: true`）。
   - 如果本机尚未安装 `interest-card-cli`，工具会自动按官方双源（`https://registry.npmjs.org/`）与渠道码（`--channel doc`）完成安装，再立即发起登录授权，一步到位。
   - 若自动安装返回 `ok: false` 且存在 `error.details.installCommand`（常见于无全局安装权限）：**将这条命令原样发给用户**，请他在自己的终端执行，完成后重新调用 `start_interest_card_login`。
   - **严禁读取、拼接或要求用户提供 Cookie。**
2. 若 `data.status === "awaiting_authorization"`：
   - **把 `data.userMessage` 一字不改地放在最终回复正文里**（不要概括或改写，确保完整 `https://creator.douyin.com/...` 链接可见）。
   - 用中文说明过期时间 `data.expiresAtText`，提示用户在已登录抖音创作者中心的浏览器中打开链接并点击「确认授权」。
   - 若用户反馈登录后到了首页、没看到弹窗：提醒他在同一个浏览器里再打开一次同一个链接，无需重新生成。
   - 不要在前台死等 `login --wait`；等用户确认后再调用 `poll_interest_card_login`。
3. 若返回 `data.previousAttempt`：说明上一次被拒绝或已过期，把原因与新链接发给用户。
4. 只有用户明确要求手机扫码，或接口自动回落 `awaiting_scan` 时，才发送 `data.qrImagePath` 对应的 PNG 图片与 `data.expiresAtText`（禁止输出字符画）。若遇到 `BROWSER_LAUNCH_FAILED` 或 `PASSPORT_QR_INIT_TIMEOUT`，切回 `mode: "link"`。

（如需单独诊断环境或重装 CLI，仍可调用 `check_interest_card_env` / `install_interest_card_cli`。）

## 第 2 步：动态读取官方 `entrySkill`

登录成功后（无需重启 Agent），立即调用 `read_entry_skill`（传入 `data.installedCli.entrySkill` 或默认路径 `~/.agents/skills/douyin-interest-card-cli/SKILL.md`）。

> 之后所有兴趣卡准入校验、开发、预览、截图与上传规则，一律以这份官方 `entrySkill` 及 `pull` 后工程内自带的 skill 为准。

## 第 3 步：列出最近改过的兴趣卡

读完 `entrySkill` 后立刻调用 `list_interest_cards`，不要等用户再催。

- **列表非空**：直接把 `data.markdownList` 作为正文 Markdown 编号列表输出（最多 10 张，格式 `1. [<name>](<url>)（<updatedAtText>）`），**不要放进代码块**。询问用户要协作哪一张，不要替用户选或提前 `pull`。
  - 用户选定后，调用 `pull_interest_card({ id, targetDir })` 拉到本地，并告知 `data.dir`。
- **列表为空**：告诉用户还没有兴趣卡，可以直接在这里新建，不要先让他去网页端建。
  - 用户已说明想做什么：先按官方 `entrySkill` 做准入校验与方向确认，再调用 `create_blank_interest_card({ confirmed: true })`。
  - 只有用户明确要求去网页端自建时，才给出入口链接：`https://creator.douyin.com/creator-micro/ai-application/creator?_withType=true&space=%22ai_ext_personal%22`。
