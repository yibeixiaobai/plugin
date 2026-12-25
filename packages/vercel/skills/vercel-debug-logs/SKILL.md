---
name: vercel-debug-logs
description: Diagnose failed Vercel builds and runtime errors using deployment build and function logs.
---

# Vercel Build & Log Debugging

Use this skill when a Vercel build fails or a production deployment returns 5xx errors.

## Workflow

1. **Pull Build Logs**: Locate the failing deployment and fetch full build/runtime logs via `mcp__vercel__*`.
2. **Isolate Root Cause**: Separate missing env vars, dependency issues, TypeScript errors, and runtime exceptions.
3. **Verify Fix**: Confirm a clean redeploy after applying the minimal code or config fix.
