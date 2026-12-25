# @winkoo-market/resolve-bridge

Cross-platform DaVinci Resolve automation plugin for Winkoo with dual **CLI + MCP** modes and adaptive **Studio Python API + Fusion Utility File IPC** transport (inspired by open-source `apvlv/davinci-resolve-mcp` and `pedrolabonia/pydavinci` patterns).

## Quick Start

```bash
# 1. Check DaVinci Resolve installation & scripting API availability
node packages/resolve-bridge/bin/resolve-cli.js doctor

# 2. Optional: install the Fusion Utility File IPC worker script
node packages/resolve-bridge/bin/resolve-cli.js setup script
```

For **Studio** external scripting, enable:
**DaVinci Resolve > Preferences > System > General > External scripting using: Local**.

## Tests

```bash
node --test packages/resolve-bridge/test/*.test.js
```
