---
name: playwright-e2e-testing
description: Drive real browsers with Playwright MCP to verify flows, catch console/network errors, and author resilient E2E tests.
---

# Playwright E2E Testing

Use this skill when reproducing frontend bugs, verifying user flows, or writing Playwright test specs.

## Workflow

1. **Navigate & Snapshot**: Open the target URL via `mcp__playwright__*` and inspect the accessibility tree.
2. **Assert Behavior**: Verify key interactions, form validations, navigation, and absence of console errors.
3. **Stabilize Selectors**: Prefer role, label, and text locators over brittle CSS/XPath selectors.
