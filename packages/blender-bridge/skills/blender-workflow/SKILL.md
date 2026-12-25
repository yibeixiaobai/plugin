---
name: blender-workflow
description: Control a local Blender 3D instance using @winkoo-market/blender-bridge MCP tools (scene inspection, modeling, materials, modifiers, keyframes, viewport screenshots, rendering, and safe bpy execution).
---

# Blender Workflow

1. Always start by calling `ping_blender` or `get_scene_info` to confirm the Blender Bridge Add-on is listening on `127.0.0.1:9876`.
2. Prefer structured tools (`create_object`, `modify_object`, `set_material`, `add_modifier`, `set_keyframe`) over `execute_python`.
3. After major geometry, lighting, or material changes, call `get_viewport_screenshot` or `render_image` to visually verify the result.
4. For destructive actions (`delete_object`, `execute_python` with OS/file calls), obtain explicit user approval before passing `confirm: true`.
