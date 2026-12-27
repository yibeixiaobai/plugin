# @winkoo-market/douyin-interest-card

抖音兴趣卡 CLI 安装、授权引导与项目协作插件。基于官方 [抖音兴趣卡 CLI 安装指南](https://lf3-static.bytednsdoc.com/obj/eden-cn/nuptubqnuhbo/interest-card-cli-installation-guide.md?c=doc) 实现，零外部运行时依赖，同时提供 **Winkoo 插件页可视化引导** 与 **Agent 对话式 MCP + Skill** 双通道体验。

## 环境要求

- Node.js `>= 22.0.0`
- 可访问 `https://registry.npmjs.org/`

## 功能一览

- **固定官方源安装**：自动附带 `--registry https://registry.npmjs.org/` 与 `--@open-dy:registry=https://registry.npmjs.org/`，默认渠道码 `--channel doc`（可通过 `DOUYIN_INTEREST_CARD_CHANNEL` 覆盖或置空）。
- **权限失败兜底**：无全局安装权限时，原样透传 `error.details.installCommand`。
- **授权登录状态机**：默认使用浏览器链接授权（不读取或索取 Cookie），支持 `previousAttempt` 换新链、二维码回落、单飞并发锁；Winkoo 插件页支持受控可取消的后台 `login --wait --link-sent --json`。
- **动态读取官方 `entrySkill`**：安全校验真实路径并读取 `~/.agents/skills/douyin-interest-card-cli/SKILL.md`，避免开发规则漂移。
- **项目协作工具**：封装 `list`（默认前 10 条 Markdown 链接列表）、`pull`（防路径穿越与非空目录覆盖）、`create --blank`（显式确认）。

## 本地调试与测试

```sh
pnpm --filter @winkoo-market/douyin-interest-card test
node packages/douyin-interest-card/bin/douyin-interest-card-cli.js doctor
node packages/douyin-interest-card/bin/douyin-interest-card-cli.js install
```

## 内置 MCP 工具

- `check_interest_card_env`
- `install_interest_card_cli`
- `start_interest_card_login`
- `poll_interest_card_login`
- `read_entry_skill`
- `list_interest_cards`
- `pull_interest_card`
- `create_blank_interest_card`
