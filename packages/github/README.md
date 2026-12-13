# GitHub

Inspect repositories, review pull requests, address review comments, triage issues, and debug GitHub Actions CI failures in Winkoo.

## Included Capabilities

- **GitHub MCP Server (`github-mcp`)**: Connects to `https://api.githubcopilot.com/mcp/` via Streamable HTTP with browser OAuth (`mcpAccounts`).
- **4 Workflow Skills (`github-skills`)**:
  - `gh-address-comments`: Fetch PR review threads and address comments cleanly.
  - `gh-fix-ci`: Inspect failing GitHub Actions checks and logs and propose targeted fixes.
  - `github-pr-review`: Review pull request diffs, checks, and discussion threads.
  - `github-issue-triage`: Search, categorize, and summarize GitHub issues.
