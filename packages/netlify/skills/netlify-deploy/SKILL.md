---
name: netlify-deploy
description: Configure netlify.toml, manage env vars, and deploy/debug sites using Netlify MCP.
---

# Netlify Deploy Workflow

Use this skill when setting up, deploying, or troubleshooting Netlify projects.

## Workflow

1. **Check Config**: Verify `netlify.toml` build command, publish directory, redirects, and functions path.
2. **Deploy & Inspect**: Trigger or inspect deploy logs and site settings via `mcp__netlify__*`.
3. **Verify Env Vars**: Ensure secrets are scoped to the right deploy contexts.
