---
name: supabase-rls-security
description: Audit and author Postgres Row Level Security (RLS) policies to prevent unauthorized data access.
---

# Supabase RLS Security

Use this skill whenever exposing tables via PostgREST or Supabase client SDKs.

## Workflow

1. **Enable RLS**: Ensure Row Level Security is enabled on all public-schema tables.
2. **Least Privilege Policies**: Scope SELECT/INSERT/UPDATE/DELETE rules explicitly to `auth.uid()` or verified roles.
3. **Verify Advisors**: Run security advisor checks to catch missing policies or over-permissive rules.
