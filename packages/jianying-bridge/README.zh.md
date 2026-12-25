# @winkoo-market/jianying-bridge（剪映 / CapCut 桥接）

跨平台 **剪映 / CapCut** 离线草稿自动化 Winkoo 插件，采用 **轻量 CLI + MCP 双模式**：
- 原生零依赖支持：草稿列表、结构读取、完整性校验、修改前自动备份、模板草稿克隆。
- 集成开源 [`pyJianYingDraft`](https://github.com/GuanYixuan/pyJianYingDraft)（国内版剪映）与 [`pyCapCut`](https://github.com/GuanYixuan/pyCapCut)（国际版 CapCut），支持多轨视频/音频/文本/SRT 字幕草稿生成。

## 快速上手

```bash
# 1. 环境诊断（检测草稿目录与 Python 依赖）
node packages/jianying-bridge/bin/jianying-cli.js doctor

# 2. 一键安装 pyJianYingDraft（国际版加 --flavor capcut）
node packages/jianying-bridge/bin/jianying-cli.js setup deps
```

## 环境变量与安全护栏

| 变量 | 默认值 | 说明 |
|---|---|---|
| `JIANYING_FLAVOR` | `jianying` | `jianying`（国内剪映） / `capcut`（国际版） |
| `JIANYING_DRAFTS_DIR` | 自动探测 | 自定义本地草稿根目录 |
| `JIANYING_PYTHON` | `python3` | Python 解释器路径 |
| `JIANYING_SAFE_MODE` | `standard` | `strict` / `standard` / `unrestricted` |
| `JIANYING_BRIDGE_HOME` | `~/.jianying-bridge` | 备份与审计日志目录 |

- 修改/覆盖已有草稿前自动备份到 `~/.jianying-bridge/backups/`。
- 审计日志保存在 `~/.jianying-bridge/logs/audit.jsonl`。

## 运行自动化测试

```bash
node --test packages/jianying-bridge/test/*.test.js
```
