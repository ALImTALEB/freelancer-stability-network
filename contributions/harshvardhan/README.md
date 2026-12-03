# Harshvardhan's marketplace contribution

This folder preserves the demonstrated marketplace version contributed by
Harshvardhan Kirtisinh Rahevar, built on the team's shared foundation.

Ali's current application remains at the repository root. This snapshot
uses a different implementation and is preserved separately for review.

## Included work
- Applications, hiring, project completion and bilateral reviews
- Job-scoped private messaging and participant authorization
- Stripe Connect sandbox payments and signed webhooks
- HTTPS gateway and restricted Docker containers
- Automated tests, security checks and verification documentation

## Run locally
Requires Node.js 24 or newer:

    cd contributions/harshvardhan/marketplace
    npm ci
    npm run dev

Open http://localhost:3100. Stop other copies using the same ports first.
Stripe requires separate local test credentials; none are included.
This version uses Accounts v1 compatibility, while Ali's newer root version
uses Accounts v2. Their databases and configuration are not interchangeable.

## Verification
The copied version passed 8 automated tests, TypeScript checks,
the production build and all three dependency audits on Windows.
Gitleaks reported no leaks in the source scan before dependencies were installed.
See marketplace/docs for the implementation and earlier verification evidence.

## Workflow location
The active contribution workflow is at the repository root:
.github/workflows/harshvardhan-marketplace.yml.
Workflow files inside the snapshot are retained as reference material.


## Follow-up security hardening
The contribution adds session-bound CSRF token validation alongside Origin checks, updates the browser client and HTTPS probe, and includes a dedicated CSRF regression test. The root Dockerfile updates Debian packages and removes npm/corepack from the runtime image because startup uses node directly. The root build excludes the independent contribution snapshot. The updated container scan and CodeQL results must be checked on the pull request after this change.
