---
name: sentry-error-triage
description: Triage Sentry issues by severity, frequency, affected users, and release version to prioritize fixes.
---

# Sentry Error Triage

Use this skill when reviewing recent errors or triaging production alerts.

## Workflow

1. **Query Issues**: Fetch unresolved or surging issues via `mcp__sentry__*`, filtered by project, environment, and release.
2. **Assess Impact**: Check event count, affected users, first/last seen, and regression status.
3. **Prioritize**: Rank issues by user impact and blast radius, linking suspect releases or commits.
