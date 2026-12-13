---
name: gh-address-comments
description: Inspect open pull request review threads and inline comments for the current branch, summarize requested changes, and apply approved fixes.
---

# Address GitHub PR Review Comments

Use this skill when the user wants to inspect or address review comments on an open pull request.

## Workflow

1. **Identify the PR**: Use `mcp__github__*` tools (or `gh pr view --json number,url,headRefName,baseRefName`) to find the open pull request for the current branch.
2. **Fetch Review Threads & Comments**: Retrieve unresolved review threads, file paths, line numbers, and reviewer comments.
3. **Summarize & Plan**: Present a concise numbered list of unresolved comments grouped by file, noting any ambiguous requests.
4. **Apply Fixes**: Implement each agreed fix cleanly, verify with the repository's relevant tests/checks, and report which comments were addressed.
