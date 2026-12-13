---
name: github-pr-review
description: Review a GitHub pull request by inspecting its diff, changed files, check status, and discussion threads.
---

# GitHub Pull Request Review

Use this skill when the user asks to review a GitHub pull request or summarize its changes and risk areas.

## Workflow

1. **Gather Context**: Fetch PR metadata, description, changed files, diff, and CI check status via `mcp__github__*` tools or `gh pr view` / `gh pr diff`.
2. **Check Correctness & Regressions**: Look for logic bugs, missing edge-case guards, lifecycle/cleanup leaks, and missing tests.
3. **Report Findings**: Organize feedback by severity (blocking issues first, then minor suggestions) with exact file paths and line references.
