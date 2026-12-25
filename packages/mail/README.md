# @winkoo-market/mail

Production-grade multi-account email plugin for Winkoo with **dual-stack protocol adapters** (Gmail REST API v1, Microsoft Graph API v1.0, and universal IMAP/SMTP), **3-layer fine-grained permissions**, **tiered encrypted secret storage**, **local Web Dashboard**, **interactive CLI wizard**, and **MCP prompt-injection defenses**.

## Highlights

- **Dual-Stack Adapters**: Native Gmail REST & Microsoft Graph APIs plus universal IMAP/SMTP (`imapflow` + `nodemailer` + `mailparser`).
- **14+ Provider Presets**: Auto-detects Gmail, Outlook/M365, QQ, 163, 126, Yeah, iCloud, Fastmail, Feishu, WeCom, Aliyun, Yahoo, Zoho, Sina, and custom IMAP/SMTP.
- **3-Layer Permission Engine**:
  1. **Global Ceiling**: Emergency read-only lock, max recipients, hourly send cap, blocked domains, blocked attachment extensions, default secret redaction.
  2. **Per-Account Capability Matrix**: 19 granular capabilities with 4 one-click presets (`readonly`, `draft` [default], `standard`, `full`).
  3. **Action Guardrails**: Folder allow/deny scope, wildcard recipient/domain lists, `requireConfirm` previews, sliding-window rate limits, and JSONL audit logs.
- **Tiered Secret Storage**: Winkoo `credentials` → OS Keychain → local AES-256-GCM encrypted vault (`0o600`). Config files store zero plaintext secrets.
- **Local Web Dashboard**: Bound strictly to `127.0.0.1` ephemeral port with one-time session token, `HttpOnly; SameSite=Strict` cookie, Host/Origin validation, and idle shutdown.
- **AI Safety**: Wraps email content in `<untrusted_email_content>` boundaries, strips hidden HTML prompt-injection blocks, and redacts OTPs/API keys by default.

## CLI Usage

```bash
mail-cli dashboard        # Launch local Web Dashboard
mail-cli add              # Interactive add-account wizard
mail-cli list             # List configured accounts
mail-cli test [id]        # Test account connection
mail-cli permissions lock on
mail-cli permissions preset <id> standard
mail-cli cache status
mail-cli audit --limit 30
mail-cli doctor
```

## OAuth2 PKCE (Optional)

Set environment variables or provide your own Desktop OAuth2 client ID/secret in the dashboard:

- `WINKOO_MAIL_GMAIL_CLIENT_ID` / `WINKOO_MAIL_GMAIL_CLIENT_SECRET`
- `WINKOO_MAIL_MS_CLIENT_ID` / `WINKOO_MAIL_MS_CLIENT_SECRET` / `WINKOO_MAIL_MS_TENANT`

## Development & Tests

```bash
cd packages/mail
npm install
npm test
```
