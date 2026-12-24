# @winkoo-market/ae-bridge（After Effects 桥接）

全端通用的 Adobe After Effects 自动化 Winkoo 插件，采用 **轻量 CLI + MCP 双模式**、**File IPC 默认直连 + 可选 CEP 低延迟 HTTP 自适应双通道**，内置 **11 大领域共 58 个工作流工具**、一键诊断安装与完善的安全护栏。

## 快速上手

```bash
# 1. 环境诊断
node packages/ae-bridge/bin/ae-cli.js doctor

# 2. 一键安装免签名 File IPC JSX 后台脚本（macOS / Windows 通用）
node packages/ae-bridge/bin/ae-cli.js setup jsx

# 3. （可选）安装低延迟 CEP HTTP 扩展面板
node packages/ae-bridge/bin/ae-cli.js setup cep
```

请在 After Effects 中开启：
**首选项 → 脚本和表达式 → 允许脚本写入文件和访问网络**

## 双模式使用

- **CLI 模式**：
  - `ae-cli system ping`
  - `ae-cli comp create --name Main --width 1920 --height 1080 --duration 10 --fps 30`
  - `ae-cli layer add-text --comp Main --text "Hello AE"`
  - `ae-cli macro capture-frame --comp Main --time 1`
  - `ae-cli tools --group layer`
- **MCP 模式**：`ae-cli mcp`（零外部依赖 stdio JSON-RPC 2.0 服务端，在 Winkoo 中通过 `./mcp` 自动挂载）

## 环境变量与安全护栏

| 变量 | 默认值 | 说明 |
|---|---|---|
| `AE_BRIDGE_TRANSPORT` | `auto` | `auto`（优先 CEP，离线回退 File IPC） / `cep` / `ipc` |
| `AE_BRIDGE_SAFE_MODE` | `standard` | `strict`（危险工具均需 `confirm: true`） / `standard` / `unrestricted` |
| `AE_BRIDGE_AUTO_BACKUP` | `1` | 是否自动定时备份工程到 `~/.ae-bridge/backups/` |
| `AE_BRIDGE_HOME` | `~/.ae-bridge` | 自定义桥接状态、队列与日志目录 |

- 每次写操作自动包裹 `app.beginUndoGroup` / `app.endUndoGroup`，支持 `Cmd/Ctrl + Z` 整步撤销。
- 审计日志保存在 `~/.ae-bridge/logs/audit.jsonl`。

## 运行自动化测试

```bash
node --test packages/ae-bridge/test/*.test.js
```
