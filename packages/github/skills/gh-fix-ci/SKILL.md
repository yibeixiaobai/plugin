---
name: gh-fix-ci
description: Inspect failing GitHub Actions workflow runs and check logs for a pull request or branch, diagnose the root cause, and propose or apply fixes.
---

# Fix GitHub Actions CI Failures

Use this skill when CI checks are failing on a branch or pull request and the user wants to diagnose and fix them.

## Workflow

1. **Locate Failing Checks**: Use `mcp__github__*` tools (or `gh pr checks` / `gh run list --branch <branch>`) to list failing workflow runs and job IDs.
2. **Inspect Logs**: Fetch only the failing job/step logs (`gh run view <run-id> --log-failed` or GitHub MCP job log tools) to isolate the exact error.
3. **Reproduce & Fix**: Reproduce the failure locally if possible, implement the minimal fix, and re-run the failing check locally before pushing.
