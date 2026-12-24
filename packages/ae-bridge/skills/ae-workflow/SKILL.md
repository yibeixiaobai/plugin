---
name: ae-workflow
description: Safe, structured workflow for automating Adobe After Effects using @winkoo-market/ae-bridge MCP tools or ae-cli.
---

# After Effects Automation Workflow

1. **Always check connectivity first**: Call `ping_ae` or `get_project_info` to confirm After Effects is running and see the active transport (`cep` or `ipc`).
2. **Backup before big changes**: Automatic backups run every 5 minutes by default, or call `backup_project` explicitly before destructive refactors.
3. **Prefer structured tools**: Use dedicated `comp`, `layer`, `anim`, `expr`, `mask`, `threeD`, `effect`, `footage`, and `render` tools instead of raw `execute_jsx`.
4. **Use matchNames for effects**: Prefer Adobe matchNames (e.g., `"ADBE Gaussian Blur 2"`) so scripts work identically across Chinese, English, and Japanese AE installations.
5. **Visual verification**: After composing layouts, typography, or transitions, call `capture_frame` to render a PNG preview and inspect the result.
6. **ES3 rule for `execute_jsx`**: When `execute_jsx` is necessary, write strict ES3 JavaScript (`var`, `function`, no `let`/`const`/arrow functions/template strings).
