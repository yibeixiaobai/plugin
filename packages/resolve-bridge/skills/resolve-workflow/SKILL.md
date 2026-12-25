---
name: resolve-workflow
description: Automate DaVinci Resolve using @winkoo-market/resolve-bridge MCP tools (projects, Media Pool, timelines, markers, LUT grading, still export verification, render queue, and safe Python scripting).
---

# DaVinci Resolve Workflow

1. Call `ping_resolve` or `get_project_info` first to verify whether Studio external scripting (`direct`) or Fusion Utility File IPC (`ipc`) is active.
2. Import media with `import_media`, create or inspect timelines with `create_timeline` / `get_timeline_info`, and append clips via `append_to_timeline`.
3. Use `export_still` after color grading (`apply_lut`) to visually verify output.
4. Always ask for user confirmation before calling `start_rendering` or destructive `execute_python` scripts.
