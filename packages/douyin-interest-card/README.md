# @winkoo-market/douyin-interest-card

Winkoo plugin for onboarding and collaborating with the official Douyin Interest Card CLI (`@open-dy/interest-card-cli`). Zero external runtime dependencies, supporting both the Winkoo Plugins page account card and stdio MCP + Skill workflows.

## Requirements

- Node.js `>= 22.0.0`
- Network access to `https://registry.npmjs.org/`

## Features

- **Official Registry Installation**: Always passes `--registry https://registry.npmjs.org/` and `--@open-dy:registry=https://registry.npmjs.org/`, defaulting to `--channel doc` (override or disable via `DOUYIN_INTEREST_CARD_CHANNEL`).
- **Permission Fallback**: Returns `error.details.installCommand` verbatim when global installation lacks permission.
- **Authorization State Machine**: Defaults to browser link authorization (never reads or requests cookies), supports `previousAttempt` renewal, QR fallback, and single-flight locking. The Plugins page card runs a cancellable background `login --wait --link-sent --json` watcher.
- **Dynamic `entrySkill` Loading**: Safely validates and reads the official `SKILL.md` installed by the CLI.
- **Project Collaboration**: Wraps `list` (top 10 Markdown links), `pull` (path traversal & non-empty directory protection), and `create --blank` (confirmation required).

## CLI & Tests

```sh
pnpm --filter @winkoo-market/douyin-interest-card test
node packages/douyin-interest-card/bin/douyin-interest-card-cli.js doctor
node packages/douyin-interest-card/bin/douyin-interest-card-cli.js tools
```
