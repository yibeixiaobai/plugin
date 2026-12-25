# @winkoo-market/jianying-bridge

Cross-platform offline draft automation plugin for **Jianying (剪映)** and **CapCut** in Winkoo, with dual **CLI + MCP** modes. Integrates with open-source [`pyJianYingDraft`](https://github.com/GuanYixuan/pyJianYingDraft) / [`pyCapCut`](https://github.com/GuanYixuan/pyCapCut) for rich multi-track authoring and includes pure-Node draft listing, inspection, validation, backup, and template cloning out of the box.

## Quick Start

```bash
# 1. Check draft directories & pyJianYingDraft / pyCapCut status
node packages/jianying-bridge/bin/jianying-cli.js doctor

# 2. Optional: install pyJianYingDraft (or pass --flavor capcut for pyCapCut)
node packages/jianying-bridge/bin/jianying-cli.js setup deps
```

## Tests

```bash
node --test packages/jianying-bridge/test/*.test.js
```
