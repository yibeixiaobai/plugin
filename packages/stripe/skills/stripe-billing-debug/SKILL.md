---
name: stripe-billing-debug
description: Inspect failed charges, subscription states, invoices, and dispute metadata via Stripe MCP.
---

# Stripe Billing Diagnostics

Use this skill when troubleshooting customer charges, refunds, or subscription lifecycle issues.

## Workflow

1. **Lookup Safely**: Fetch customer, invoice, payment intent, and subscription objects read-only first.
2. **Trace Timeline**: Inspect status transitions, failure codes, and webhook events.
3. **Require Approval**: Never issue refunds, cancellations, or live mutations without explicit confirmation.
