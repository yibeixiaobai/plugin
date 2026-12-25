# @winkoo-market/blender-bridge（Blender 桥接）

跨平台 Blender 3D 自动化 Winkoo 插件，采用 **轻量 CLI + MCP 双模式**，通过本地 **TCP Socket Add-on**（默认 `127.0.0.1:9876`，兼容开源项目 `ahujasid/mcp-for-blender` 的 JSON 协议）控制运行中的 Blender。

## 快速上手

```bash
# 1. 环境诊断
node packages/blender-bridge/bin/blender-cli.js doctor

# 2. 一键安装 Blender Add-on 到用户插件目录
node packages/blender-bridge/bin/blender-cli.js setup addon
```

在 Blender 中打开 **编辑 → 偏好设置 → 插件**，勾选启用 **Blender Bridge (MCP)**，然后在 3D 视口按 `N` 打开右侧面板 → **Blender Bridge** → 点击 **Start Server**。

## 环境变量与安全护栏

| 变量 | 默认值 | 说明 |
|---|---|---|
| `BLENDER_HOST` | `127.0.0.1` | Add-on Socket 主机 |
| `BLENDER_PORT` | `9876` | Add-on Socket 端口（兼容 `mcp-for-blender`） |
| `BLENDER_SAFE_MODE` | `standard` | `strict`（危险工具均需 `confirm: true`） / `standard` / `unrestricted` |
| `BLENDER_BRIDGE_HOME` | `~/.blender-bridge` | 审计日志与状态目录 |

- 审计日志保存在 `~/.blender-bridge/logs/audit.jsonl`。
- 写操作在 Blender 端默认压入 Undo 历史（`bpy.ops.ed.undo_push`）。

## 运行自动化测试

```bash
node --test packages/blender-bridge/test/*.test.js
```
