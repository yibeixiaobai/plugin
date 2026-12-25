---
name: context7-docs-lookup
description: Resolve library IDs and pull current version-specific documentation before writing code against third-party SDKs.
---

# Context7 Docs Lookup

Use this skill when using unfamiliar, fast-moving, or newly upgraded libraries and frameworks.

## Workflow

1. **Detect Version**: Check `package.json`, `pyproject.toml`, or lockfiles for the installed library version.
2. **Resolve & Query**: Use `mcp__context7__*` to resolve the library ID and query docs for the exact feature or API.
3. **Apply Accurately**: Follow current API signatures and migration notes instead of outdated patterns.
