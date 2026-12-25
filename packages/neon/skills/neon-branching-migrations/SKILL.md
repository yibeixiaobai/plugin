---
name: neon-branching-migrations
description: Test schema changes safely on isolated Neon Postgres branches before promoting to production.
---

# Neon Branching & Migrations

Use this skill when evolving schemas or debugging queries on Neon Postgres.

## Workflow

1. **Create Preview Branch**: Branch from main/dev before applying risky schema or data changes.
2. **Run & Verify**: Execute migration SQL via `mcp__neon__*` and validate query plans.
3. **Promote Safely**: Confirm diffs and clean up temporary branches when finished.
