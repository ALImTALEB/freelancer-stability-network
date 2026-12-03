# Security design and release limits

## Controls implemented

- Passwords: random salt + Node scrypt; no plaintext persistence or credential/session logging. Login runs a password derivation for unknown users too.
- Sessions: random 256-bit opaque values, only SHA-256 token hashes stored, HttpOnly/SameSite=Lax cookies, seven-day expiry, server revocation on logout. Production sets Secure and requires HTTPS APP_ORIGIN.
- Authorization: clients own jobs and hiring/completion/payment actions; freelancers own applications; only conversation participants read/write messages; only job participants review completed work. Admin UUIDs come exclusively from server configuration, never a registration field.
- CSRF: all browser mutations require the configured exact Origin; development permits only the equivalent loopback alias on that port. Stripe webhook alone bypasses Origin and instead requires a verified signature over the raw body.
- Input/output: strict Zod mutation schemas, bounded bodies/text/result sets, UUID checks, parameterized SQL, React escaping, HTTP(S)-only portfolio URLs, no arbitrary HTML rendering. No card data enters our API.
- Browser: per-request nonce CSP scripts, no framing/objects, restricted connections, MIME/frame/referrer/permissions headers. Production scripts and styles require a nonce or an allowed origin. Development permits inline styles/eval for framework tooling; production omits both unsafe-inline and unsafe-eval. Static assets also receive MIME/frame/referrer/permissions headers. Dynamic rendering supplies fresh nonces.
- Abuse: global API and authentication rate limits; the API is private to loopback or the Compose network. Only the web port is exposed locally. Limiters are in-process and appropriate to this single-process MVP; a multi-instance deployment requires a shared store and deliberate trusted-proxy configuration.
- Storage: PostgreSQL-compatible schemas, constraints, serialized transactions, atomic persistent snapshots, exclusive writer lock, previous snapshot retained, no automatic recovery/reset. Existing account/job data is migrated additively. Stop the server and back up `server/data` before updating/restoring.
- Payments: see PAYMENTS.md. Test-only configuration, owner/assignment checks, immutable accepted budgets, Connect account readiness, Stripe-hosted card collection, webhook signatures/amount/currency validation, unique job payment and Stripe idempotency.
- Containers: digest-pinned Node build stage and minimal distroless runtime (no shell/package manager), multi-stage build, non-root application users, read-only filesystems, bounded temporary storage, capability drops, no-new-privileges, healthchecks and a dedicated data volume. Single API instance only.

## SDLC controls

Actions are pinned to verified upstream commit SHAs; the Node base image is pinned by digest. Dependabot covers root/client/server npm, Actions and Docker.

`ci.yml`: types, API/persistence/security tests, production build, dependency audits, browser tests.
`codeql.yml`: JavaScript/TypeScript static analysis.
`security.yml`: Gitleaks redacted source scan, all three deployed Docker image scans via Trivy, disposable Compose environment and ZAP baseline DAST. Failures block those checks; do not bypass findings to obtain a green badge. The CI ZAP baseline is passive/unauthenticated and runs against an isolated HTTPS gateway. Every Medium/High alert and missing required browser/cookie protections block the gate; lower-risk/informational alerts remain in the report for review. Authenticated abuse cases are covered by integration tests. The test scanner accepts the isolated localhost CA; this never disables application TLS verification or substitutes for a trusted public certificate. DAST is not a penetration-test certificate.

The repository owner must enable protected main, require PRs and at least one reviewer, require these successful checks, disable force pushes/deletion, and enable GitHub secret scanning/push protection and Dependabot alerts where supported. Avoid direct pushes to main. Source YAML does not configure these hosted settings, and private-repository availability can depend on the GitHub plan.

## Operational boundaries

This is a tested single-process academic MVP, not a claim of perfect security or production certification. PGlite uses RAM with durable full snapshots and does not support multiple API replicas. Snapshot writes scale poorly with large datasets; migrate the adapter to managed PostgreSQL, use versioned migrations and scheduled encrypted backups before scaling. Message polling/result limits and candidate limits are documented in REQUIREMENTS.md. Email verification, account recovery, 2FA, fraud detection, end-to-end message encryption, complex arbitration and automated moderation are not implemented. Review comments remain user-generated content that operators may need to moderate operationally.

No public deployment, branch protection, external CodeQL/CI success, external DAST result or real Stripe test transaction is asserted without evidence in VERIFICATION.md. Configure TLS and backups before sharing a hosted environment. The optional Nginx HTTPS profile requires certificate/key injection, working DNS and inbound 80/443. It runs non-root, drops all capabilities and mounts keys read-only. Private keys are excluded from source archives as well as Git and Docker contexts. Hosting credentials/domain are not bundled.

## Reporting a problem

Do not post credentials or private data in public issues. Report a minimal reproduction privately to the project owners. Revoke any exposed keys immediately. Back up existing data before a recovery action and keep access restricted.


## December 2026 CSRF hardening

Cookie-authenticated mutations now require a session-bound HMAC CSRF token in a custom header, in addition to the existing exact Origin allowlist. The token is compared with an HttpOnly cookie and the expected session-derived value. A per-process random secret signs the tokens; GET /api/csrf refreshes them after a restart. Login rotates the session and token, and logout clears both cookies. The endpoint does not enable cross-origin reads. Browser calls fetch tokens automatically. Tests exercise missing, forged, cross-session and pre-login token rejection, legitimate use and signed webhook routing.

The initial CodeQL finding did not recognize the custom Origin middleware. Token validation adds an explicit additional control; no rule is disabled or alert suppressed. Hosted CodeQL still needs to confirm the updated analysis.
