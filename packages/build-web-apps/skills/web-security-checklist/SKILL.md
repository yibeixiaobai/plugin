---
name: web-security-checklist
description: Review web apps for XSS, CSRF, SSRF, auth gaps, secret exposure, and insecure HTTP headers.
---

# Web Security Checklist

Use this skill before shipping authentication, user input handling, or external API integrations.

## Checklist

1. **Input & Output**: Sanitize untrusted HTML, parameterize SQL, and encode outputs safely.
2. **Auth & Sessions**: Enforce server-side authorization on every mutation; use `HttpOnly`, `Secure`, `SameSite` cookies.
3. **Secrets & Headers**: Never expose private keys to client bundles; configure CSP, CORS, and rate limiting.
