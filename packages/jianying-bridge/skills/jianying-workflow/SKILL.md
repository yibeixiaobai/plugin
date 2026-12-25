---
name: jianying-workflow
description: Manage, back up, clone, and generate local Jianying / CapCut drafts offline using @winkoo-market/jianying-bridge MCP tools (powered by pyJianYingDraft / pyCapCut).
---

# Jianying / CapCut Workflow

1. Call `check_jianying_env` or `list_drafts` first to verify the local drafts directory and Python draft engine availability.
2. Always call `backup_draft` before overwriting or modifying an existing draft.
3. For batch video production from an existing design, use `clone_template_draft` with string replacements.
4. For programmatic multi-track generation (video, audio, text, SRT subtitles), use `create_draft_from_spec` or `import_srt_to_draft`.
