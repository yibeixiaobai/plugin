# @winkoo-market/resolve-bridge（达芬奇 Resolve 桥接）

跨平台 DaVinci Resolve 自动化 Winkoo 插件，采用 **轻量 CLI + MCP 双模式**，参考开源项目 `apvlv/davinci-resolve-mcp` 与 `pedrolabonia/pydavinci` 的 API 约定，支持 **Studio 外部脚本直连** 与 **Fusion Utility File IPC** 双通道自适应。

## 快速上手

```bash
# 1. 环境诊断
node packages/resolve-bridge/bin/resolve-cli.js doctor

# 2. （可选）安装 Fusion Utility 轮询脚本到用户目录
node packages/resolve-bridge/bin/resolve-cli.js setup script
```

如使用 **DaVinci Resolve Studio**，请在达芬奇中开启：
**偏好设置 → 系统 → 常规 → 外部脚本使用：本地 (Local)**。

## 环境变量与安全护栏

| 变量 | 默认值 | 说明 |
|---|---|---|
| `RESOLVE_TRANSPORT` | `auto` | `auto`（优先外部 Python API，回退 File IPC） / `direct` / `ipc` |
| `RESOLVE_PYTHON` | `python3` | Python 解释器路径 |
| `RESOLVE_SAFE_MODE` | `standard` | `strict` / `standard` / `unrestricted` |
| `RESOLVE_BRIDGE_HOME` | `~/.resolve-bridge` | 队列、日志与状态目录 |

- 审计日志保存在 `~/.resolve-bridge/logs/audit.jsonl`。

## 运行自动化测试

```bash
node --test packages/resolve-bridge/test/*.test.js
```
