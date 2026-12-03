# Secure operation and demonstration — step by step

This guide maps directly to the four course security categories: **secure software development**, **security of the pipeline**, **container security**, and **software security**. A successful local page alone does not prove all four; use the checks below and record evidence. External GitHub/Stripe/hosting steps must be completed in those accounts.

## 1. Receive the final code safely

Connect GitHub in ChatGPT Settings → Apps/Plugins → GitHub → Connect. Authorize only the required repository, ALImTALEB/freelancer-stability-network. Organization approval may be needed. Never share tokens/passwords in chat. The delivered branch must be reviewed before merging into main.

Back up your current folder and stop the running app with Ctrl+C (answer Y if asked). Preserve `server/data/snapshots` and any local environment files. See WINDOWS_SETUP.md for the separate-folder ZIP option; do not overwrite or delete your existing database.

## 2. Native Windows startup

Open PowerShell in the final project folder (the one with root `package.json`):

```powershell
node --version
npm.cmd ci
npm.cmd run dev
```

Expected: Node 24 or later, installs complete, API readiness on 4100, frontend ready on 3100. Visit **http://localhost:3100**. Keep the terminal open. This local option demonstrates application security; use Docker below to demonstrate container controls too. Do not run both on the same port simultaneously.

## 3. Run application verification

In a second PowerShell window in that folder:

```powershell
npm.cmd run check
npm.cmd run audit
npx.cmd playwright install chromium
npm.cmd run test:e2e
node scripts/security-smoke.mjs
```

Expected: TypeScript/tests/build pass; browser tests pass; audits report their actual current results; smoke prints its passed controls. Scans are time-dependent; investigate new findings instead of bypassing the gate. Browser tests create real isolated user sessions and test records, so use a demonstration/test copy of the data.

## 4. Container startup and security evidence

Install Docker Desktop for Windows using its official installer, enable its supported WSL2 backend if requested, and wait for **Engine running**. Then stop the native app and run:

```powershell
docker version
docker compose version
docker compose config --quiet
docker compose up --build -d --wait
docker compose ps
```

Expected: API and web healthy, only web published on **127.0.0.1:3100**. Visit http://localhost:3100. Check both application processes:

```powershell
docker compose exec api /usr/local/bin/node -p "process.getuid()"
docker compose exec web /usr/local/bin/node -p "process.getuid()"
docker inspect $(docker compose ps -q api) --format '{{.Config.User}} readOnly={{.HostConfig.ReadonlyRootfs}} caps={{json .HostConfig.CapDrop}} security={{json .HostConfig.SecurityOpt}}'
docker inspect $(docker compose ps -q web) --format '{{.Config.User}} readOnly={{.HostConfig.ReadonlyRootfs}} caps={{json .HostConfig.CapDrop}} security={{json .HostConfig.SecurityOpt}}'
```

Expected: UID 1000 (non-root), `readOnly=true`, `caps=["ALL"]`, `no-new-privileges`. Both runtime images are distroless: no shell, npm/npx/yarn or general-purpose package manager. The process command is Node directly. Node build/binary, distroless runtime, and optional non-root Nginx gateway bases are pinned to reviewed digests. The API data directory is the sole persistent writable application volume; temporary writes use tmpfs. Do not add privileged mode or extra capabilities to repair an error.

For container scan evidence, use the Security and containers workflow. If Trivy is installed locally, run `trivy image --severity HIGH,CRITICAL freelancer-stability-network-api` and the equivalent web scan. Report the complete result and timestamp. Do not suppress findings without documented justification. Hosted DAST uses ZAP against the disposable Compose test environment.

## 5. Demonstrate real user behavior

1. In a regular browser, create a **client** and complete the organization profile. Post a meaningful job requiring React and TypeScript, with a realistic budget.
2. In a private/incognito window, create a **freelancer**, set React/TypeScript skills, experience and an HTTP(S) portfolio. Browse/filter the job; demonstrate the percentage match. Apply with a meaningful cover letter.
3. From the application, message the client. The client opens the project → Applicants, checks profile/skill score, and hires the freelancer.
4. Open Projects & messages in both windows. Send messages both directions. Messages are private to those two participants; only the latest 100 are displayed, with polling every 10 seconds.
5. The client marks the assigned project completed. Each participant reviews the other once. Show the reputation average/count. Repeated or premature reviews are rejected server-side.
6. Demonstrate the payment unavailable banner if no Stripe account exists. Use PAYMENTS.md to enable actual Stripe Connect test onboarding and hosted Checkout. A real Stripe acceptance demonstration requires the account and keys; no fake success is shown.

## 6. Show software-security evidence

For encrypted local testing and production Secure-cookie flags, follow DEPLOYMENT.md's local HTTPS steps and run `node scripts/security-https-smoke.mjs` with the explicit local CA. The included HTTPS verification report shows this check passed in Cloud. Default localhost:3100 remains the simpler HTTP-only local demo mode.


Open browser DevTools (F12) → Network. Reload the page and inspect the document response:

- Content-Security-Policy has a new nonce, `frame-ancestors 'none'`, `object-src 'none'`, and a restricted script policy.
- X-Content-Type-Options is nosniff; X-Frame-Options is DENY.
- After login, inspect cookies in DevTools → Application: the session is HttpOnly and SameSite=Lax. It is not readable by page JavaScript.
- In a third signed-out/private browser, protected resources return 401; a different authenticated account cannot read another conversation/payment. Use the automated integration tests for repeatable authorization evidence, not a claim based on hiding UI buttons.
- Attempt role/owner/price tampering only in the test environment. The server rejects forged role/owner fields, unauthorized object IDs, supplied payment amounts and invalid reviews. Test output records these cases.

**Local HTTP versus hosting:** localhost is for local development/demo. Production requires an HTTPS APP_ORIGIN and Secure cookies; the API refuses production startup without HTTPS configuration. Use DEPLOYMENT.md's HTTPS profile and a domain you control before exposing the app publicly. Do not claim local HTTP demonstrates transport encryption or disable Secure cookies on a public host.

## 7. Enable security of the pipeline and secure development

After the final code is in GitHub:

1. Open repository **Actions**. Verify CI, CodeQL and Security and containers all finish successfully. Review the job logs/artifacts, including ZAP; source configuration is not proof a hosted run passed.
2. Open **Settings → Rules → Rulesets** (or Branches → Branch protection, depending on your GitHub UI/plan). Target main and enable the rule.
3. Require pull requests and at least one approving review; dismiss stale approvals, require conversations to be resolved, and require the successful `verify`, `analyze`, `secrets`, and `containers` checks after their first runs. Disable force pushes/deletions and avoid bypasses. Confirm actual job/check names in your repository.
4. Enable Dependabot alerts, secret scanning and push protection under Security/Code security settings where your GitHub plan supports them. Dependabot update configuration covers all three npm packages, action SHAs and Docker base updates.
5. Work on feature branches → open PR → peer reviews → passing checks → merge. Do not push directly to main. Use exact lockfiles with npm ci, never commit real .env/data, and keep least-privilege workflow permissions.

GitHub Actions are pinned to verified commit SHAs. No `pull_request_target` workflow executes untrusted PR code with secrets. Build-time package installation is separated from minimal runtime images; credentials are injected at runtime and excluded from build contexts. The code does not provision a production host or auto-deploy without operator configuration.

## 8. Verify production and preserve data

For a hosted demonstration, configure domain/DNS, HTTPS, production origin, test Stripe secrets/webhook and an off-host backup. Verify login/logout over HTTPS and Secure cookie flags, a real test-mode Stripe event, health after restart, and access denials. Do not call hosting or Stripe acceptance complete before those checks.

For shutdown:

```powershell
docker compose down
```

This retains the data volume. **Do not use `down -v`** unless you intentionally want to destroy the demonstration database. See DEPLOYMENT.md for stopped-store backup/restore instructions. Keep the original Windows database backup intact.

## Evidence to keep for the assessment

- Successful test/build output and the two-browser workflow screenshots.
- Current dependency and full container scan reports, with timestamps and any reviewed exceptions.
- Docker non-root/read-only/capability inspection, health and restart evidence.
- GitHub passing workflow URLs, actual branch-rule settings and a reviewed PR.
- CSP/cookie evidence over HTTPS for production; private data/forged input denial tests.
- A real Stripe test Dashboard/webhook record once configured. Until then label payment testing as isolated backend fixtures.

These controls reduce specific risks and are testable. They do not imply that any software is universally error-free or immune to future vulnerabilities.
