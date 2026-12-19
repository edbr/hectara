# Passwordless launch checklist

The account service now uses D1 and Resend. Use the [current setup guide](../README.md#stripe-setup). The older planning notes below describe the previous implementation.

- Verify that a signed-out plan selection goes directly to Stripe and the map stays locked after a canceled payment.
- Test each cycle with a sandbox card. Close one tab before the redirect to test webhook-only delivery. Check that replaying the event sends no duplicate email.
- Confirm the link works once, then test sign-out, requesting another link, subscription cancellation and account isolation.
- Before switching over, reconcile any prior paid accounts. Legacy subscriptions linked to Clerk lack the new purchase records and will need a verified migration. Keep historical customer mappings until reconciled.
- Review duplicate purchases across signed-out browsers, refund and dispute handling, and tax settings before live use.

## Historical integration review


Stripe’s implementation planner returned the hosted web subscription blueprint for the Hectara sandbox. Keep one self-service product with identical access at R$ 29,90 weekly, R$ 69,90 monthly or R$ 599,90 annually. Require payment before access. Keep the address search and plan comparison public.

## Verify deployment before taking payments

At review time, anonymous GET requests to https://hectara.edbelluti.com/ returned 200, the billing status endpoint returned 404 and the Portuguese map page returned 200. A page response alone cannot establish whether the interactive map mounted. These responses differ from the local Worker contract.

- [ ] Confirm that the intended Git revision and the Worker in wrangler.jsonc serve the custom domain, including /api/billing/*, localized app pages and /tiles/*. Check for competing static hosting or cached responses.
- [ ] In staging use the Clerk publishable key at build and runtime, and Clerk and Stripe sandbox secret keys only in Worker secrets. Stripe MCP OAuth is separate from runtime credentials.
- [ ] In a signed-out browser expect /api/billing/pt-br/status and protected tile requests to return 401, and /pt-br/app/ to redirect to sign-in. Expect a signed-in unpaid visitor to reach plans and get 403 on protected tiles. Verify that the map canvas never mounts.
- [ ] Configure the Stripe customer portal for payment updates and cancellation at period end. Confirm tax obligations and recurring payment disclosures before live activation.

## Keep the current access checks

The Worker obtains the user from Clerk. billing.ts maps that user to a Stripe customer in private metadata, separates test and live IDs, and derives prices from src/config/plans.ts. It checks ownership, interval, currency, amount, status, latest invoice and expiration. Continue verifying access server-side even when a checkout returns successfully. Keep client-provided customer IDs, amounts and success flags out of authorization decisions.

## Prioritized improvements

1. **Prevent duplicate checkout attempts.** billing.ts uses the current minute plus open session IDs for idempotency. Two different plan requests can collide, and a retry after a timeout can get a different key. Persist an attempt and immutable parameters before calling Stripe. Serialize checkout creation per Clerk user and environment. Reuse the same key and session for retries. Explicitly retire a prior attempt when switching plans. Test concurrent tabs and a lost response.
2. **Track subscription changes.** The existing live checks work without webhooks but depend on Stripe availability. Add a durable billing record and a dedicated webhook endpoint. Verify raw request signatures with Stripe’s SDK and a separate signing secret. Handle checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.updated and customer.subscription.deleted. Retrieve current Stripe state, validate identity and price, and commit the update and event ID atomically. Reconcile missing events. Only a verified paid period grants access. Keep the current live check for delayed events. Decide how to handle refunds and disputes explicitly.
3. **Simplify the catalog.** Replace inline product creation with one Product and three recurring Price IDs per environment. Validate Price IDs on the server and preserve existing subscribers during migration. Keep switching disabled in the portal until proration and access rules are tested.
4. **Upgrade billing separately.** The code pins 2024-06-20 and reads subscription.current_period_end. Before moving to flexible billing, migrate period checks to subscription items and retest invoice fields and webhook versions. Avoid changing the version alone.

## Sandbox acceptance tests

For each cycle, confirm the exact BRL total and renewal frequency in hosted Checkout. Test cancellation, decline, additional authentication, successful payment and return to the chosen property. Verify account isolation with a second Clerk user. Test portal cancellation, renewal failure and recovery using sandbox subscriptions. Replay duplicate and out-of-order events once webhooks exist. Confirm no duplicate subscriptions after a double submit. Repeat the anonymous route checks after deployment.

References: [Hosted subscriptions](https://docs.stripe.com/billing/subscriptions/build-subscriptions), [subscription events](https://docs.stripe.com/billing/subscriptions/webhooks), [billing period migration](https://docs.stripe.com/changelog/basil/2025-03-31/deprecate-subscription-current-period-start-and-end), [sandbox testing](https://docs.stripe.com/testing).
