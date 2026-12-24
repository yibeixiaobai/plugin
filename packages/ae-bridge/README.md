# @winkoo-market/ae-bridge

Cross-platform Adobe After Effects automation plugin for Winkoo with **dual CLI + MCP modes**, **adaptive File IPC + optional CEP HTTP acceleration**, **58 workflow tools across 11 domains**, automated diagnostics, and safety guardrails.

## Quick Start

```bash
# 1. Diagnose environment
node packages/ae-bridge/bin/ae-cli.js doctor

# 2. Install signature-free File IPC JSX worker (macOS & Windows)
node packages/ae-bridge/bin/ae-cli.js setup jsx

# 3. (Optional) Install low-latency CEP HTTP panel
node packages/ae-bridge/bin/ae-cli.js setup cep
```

In After Effects, enable:
**Preferences → Scripting & Expressions → Allow Scripts to Write Files and Access Network**

## Dual Modes

- **CLI mode**: `ae-cli comp create --name Main --width 1920 --height 1080 --duration 10 --fps 30`
- **MCP mode**: `ae-cli mcp` (zero-dependency JSON-RPC 2.0 over stdio, registered automatically in Winkoo via `./mcp`)

## Safety Guardrails

- Every write operation is wrapped in `app.beginUndoGroup` / `app.endUndoGroup`.
- Configurable `AE_BRIDGE_SAFE_MODE`: `standard` (default), `strict`, or `unrestricted`.
- Automatic timestamped project backups (`AE_BRIDGE_AUTO_BACKUP=1`, default interval 300s).
- Audit log written to `~/.ae-bridge/logs/audit.jsonl`.

## Run Tests

```bash
node --test packages/ae-bridge/test/*.test.js
```
