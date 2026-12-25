---
name: stripe-integration
description: Implement Stripe Checkout, subscriptions, and webhook signature verification following current API guidance.
---

# Stripe Integration

Use this skill when building payments, subscriptions, or billing portals with Stripe.

## Workflow

1. **Confirm Mode**: Verify whether work targets test mode/sandbox or live mode before any write action.
2. **Idempotency & Webhooks**: Always verify webhook signatures and drive fulfillment from verified events.
3. **Check Docs**: Use `mcp__stripe__*` documentation lookups for current API versions and prices.
