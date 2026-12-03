# Stripe Connect test payments

No Stripe account is required for registration, matching, applications, hiring, messaging, completion or reviews. Payment buttons remain unavailable without configuration. This release accepts **test keys only** and never stores card data. There is no fake "paid" switch.

## One-time platform setup

1. Create a Stripe account at https://dashboard.stripe.com/register. In the Dashboard select test mode (or a test sandbox) and enable Connect. Choose a marketplace/platform setup supporting Express connected accounts and destination charges. Country and feature eligibility depend on your Stripe account; complete any Stripe-requested platform setup.
2. Copy the test secret key from the Dashboard API keys into `server/.env`, using `server/.env.example` as the template. Never paste keys into chat, source code or Git. A publishable key is not needed for server-created hosted Checkout.
3. Install Stripe CLI using Stripe's official instructions: https://docs.stripe.com/stripe-cli . Run `stripe login` locally, then:

   ```powershell
   stripe listen --forward-to http://localhost:4100/api/payments/webhook
   ```

4. Set `STRIPE_WEBHOOK_SECRET` in `server/.env` to the `whsec_...` signing secret printed by that listener. Keep the listener running. Restart `npm.cmd run dev` after changes. Both the test secret and webhook signing secret are required.
5. Sign in as a freelancer, open **Projects & messages → Projects & applications → Set up test payouts**. Complete Stripe's test onboarding with the test details Stripe documents for your account country. Do not submit real sensitive information for a classroom demonstration. On return, refresh the workspace; payout readiness must be true.
6. A client posts a job. The freelancer applies; the client hires them. As the client, choose **Pay in Stripe test mode**. Use Stripe's documented successful test card `4242 4242 4242 4242`, any future expiry, and a test CVC/postcode when requested. Test card documentation: https://docs.stripe.com/testing . Never use a real card in test mode.
7. Stripe sends a signed webhook. Refresh the workspace and verify **Payment: paid**. Returning to the success URL alone does not mark payment as paid. Check the same payment in Stripe's test Dashboard and verify the connected account destination.

## Hosting

Create a webhook destination for `https://YOUR_DOMAIN/api/payments/webhook` with `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `checkout.session.expired`. Use that destination's signing secret, which differs from the CLI listener secret. Configure keys on the host; never put them in image build arguments. Run production behind HTTPS and set the exact `APP_ORIGIN`.

## Payment safeguards and limitations

- Only the owning client can pay a legitimately assigned project. The backend derives amount, client, freelancer and destination; unexpected request fields are rejected. USD is the sole currency, with no platform fee in this MVP.
- One payment record per job and a Stripe idempotency key prevent duplicate concurrent checkout creation. Existing sessions are retrieved before reuse; confirmed payments cannot be paid again. A failed setup older than 23 hours requires operator reconciliation before retry, avoiding Stripe's key-retention boundary.
- Connected accounts must be charge/payout ready. Signatures, test mode, session ID, currency and exact amount are checked before updating payment state. Repeated delivery is safe; expiry cannot revert paid status.
- Checkout expiration is intentionally blocked from automatic retry. The operator must reconcile Stripe first; never manually change a paid payment to pending. Refund/dispute management and multiple installments are outside this PRD's MVP.
- Tests stub SDK network operations and use real Stripe signature helpers. They demonstrate our backend controls, not successful settlement in Stripe. A real test transaction remains a required manual acceptance step when credentials exist.
