---
name: feishu-docs-wiki
description: Search, read, create, and organize Feishu/Lark cloud documents, wiki spaces, and Bitable records.
---

# Feishu Docs & Wiki Workflow

Use this skill when working with Feishu/Lark docs, knowledge bases, and Bitable tables.

## Setup

Requires `FEISHU_APP_ID` and `FEISHU_APP_SECRET` from Feishu Open Platform stored in Winkoo Credentials.

## Workflow

1. **Locate Resources**: Search documents, wiki nodes, or Bitable tables via `mcp__feishu__*`.
2. **Respect Permissions**: Report missing app scopes clearly if an API call returns permission errors.
3. **Structured Output**: Keep tables, headings, and task owners well-formatted.
