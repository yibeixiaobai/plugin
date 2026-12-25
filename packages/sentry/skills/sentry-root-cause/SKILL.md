---
name: sentry-root-cause
description: Trace a Sentry exception to local source code, identify root cause, and draft a minimal verified fix.
---

# Sentry Root Cause Analysis

Use this skill when debugging a specific Sentry issue or event ID.

## Workflow

1. **Inspect Event**: Pull stack trace, breadcrumbs, tags, request metadata, and release info.
2. **Locate Code**: Map top application frames to local repository files.
3. **Fix & Guard**: Identify the exact failure mode, write a minimal fix, and add regression tests.
