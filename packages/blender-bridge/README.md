# @winkoo-market/blender-bridge

Cross-platform Blender 3D automation plugin for Winkoo with dual **CLI + MCP** modes, a local **TCP Socket Add-on** (compatible with the open-source `ahujasid/mcp-for-blender` JSON-over-TCP protocol on `127.0.0.1:9876`), diagnostics, one-click add-on install, and safety guardrails.

## Quick Start

```bash
# 1. Check local Blender & socket status
node packages/blender-bridge/bin/blender-cli.js doctor

# 2. Install the Blender Add-on to your user scripts directory
node packages/blender-bridge/bin/blender-cli.js setup addon

# 3. Enable "Blender Bridge (MCP)" in Blender Preferences > Add-ons,
#    press N in the 3D Viewport -> "Blender Bridge" tab -> "Start Server".
```

## Dual Modes

- **CLI**: `blender-cli ping`, `blender-cli scene info`, `blender-cli object create --type cube --name Hero`, `blender-cli viewport screenshot`, `blender-cli tools`
- **MCP**: `blender-cli mcp` (zero-dependency stdio JSON-RPC 2.0 server mounted via `./mcp` in Winkoo)

## Tests

```bash
node --test packages/blender-bridge/test/*.test.js
```
