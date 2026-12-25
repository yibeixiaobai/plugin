---
name: supabase-schema-migrations
description: Design Postgres schemas, inspect tables safely, and generate reversible Supabase SQL migrations.
---

# Supabase Schema & Migrations

Use this skill when creating tables, updating indexes, or running schema migrations on Supabase.

## Workflow

1. **Inspect Existing Schema**: Query current tables, foreign keys, and extensions via `mcp__supabase__*`.
2. **Author Safe SQL**: Use explicit types, constraints, and indexes; avoid destructive drops without backup/confirmation.
3. **Verify State**: Re-check schema advisors and query behavior after applying migrations.
