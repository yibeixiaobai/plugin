# Mail (`@winkoo-market/mail`)

Add and manage multiple email accounts directly in Winkoo **Settings → Mail** with clear per-action permissions.

## Highlights

- **One-Click Provider Presets**: Gmail, Outlook, QQ, 163, 126, iCloud, Feishu, WeCom, Aliyun, and custom email accounts with concise setup guidance.
- **3-State Granular Permissions**: Organized into Read, Write & Delete, Organization & Rules, and Background & Safety groups. Each action supports **Allow / Ask / Deny**; ungranted actions appear dimmed with **Add**.
- **Simple Safety Controls**: Pause all writes, hide verification codes & passwords automatically, and optional header-only caching.
- **Zero Plaintext Secrets**: Passwords and authorization codes are saved only in OS Keychain / Winkoo credentials / AES-256-GCM local vault.

## CLI (Optional)

```bash
mail-cli add
mail-cli list
mail-cli test [accountId]
mail-cli permissions show [accountId]
mail-cli permissions set <accountId> send ask
mail-cli permissions lock on
mail-cli cache status
mail-cli audit --limit 30
mail-cli doctor
```
