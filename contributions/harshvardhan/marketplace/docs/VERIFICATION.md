# Release verification — 2026-11-17

Source: original uploaded ZIP and teammate's GitHub main ZIP match. GitHub ZIP revision: `3268df305abf1f69f9ad064bbafe409fe7bcc52a`. The updated project is delivered separately; no files on the user's Windows machine or Ali's repository have been modified by this cloud session.

| Check | Actual result |
| --- | --- |
| `npm run check` | Passed: TypeScript, 8 API/security/persistence/matching tests, API and frontend production builds |
| Browser tests on the final production frontend | 2 passed (29.1 seconds): profile/skills, job CRUD, matching, application, hiring, two-user private chat, completion, bilateral reviews, mobile layout |
| Dependency audits (root/server/client) | 0 known vulnerabilities in each package set |
| Semgrep community SAST | 77 Node.js/OWASP rules, 12 API/UI source files, 0 findings and 0 parser errors |
| Source secret scan | No secrets in the sanitized release source; generated dependencies, data and ignored local keys excluded |
| API and web image scans | 0 High/Critical findings, including unfixed advisories |
| Final HTTPS gateway image scan | 0 High/Critical findings, including unfixed advisories; libxslt patched to at least 1.1.43-r4 |
| Runtime configuration | API/web/gateway non-root; read-only roots; all capabilities dropped; no-new-privileges; healthy services |
| HTTPS verification | Passed with explicit local test CA and TLS verification enabled: production Secure/HttpOnly/SameSite/host-only cookies, strict CSP, static MIME headers, HSTS, Origin denial and logout revocation |
| ZAP 2.17 active scan over HTTPS | 0 High, 0 Medium, 0 Low alerts; 3 informational types retained and reviewed in dast-report.html |
| Local read performance | 20 sequential requests each: p95 homepage 19 ms, jobs 7 ms, health 2 ms. This is not a load/production guarantee |
| Real Stripe test transaction | Pending Stripe Connect account/credentials; backend SDK fixtures and real signature/negative tests pass |
| Hosted GitHub workflows and protected branch | Configuration supplied; owner/account/repository access is required to execute/enforce these remotely |
| Public trusted-HTTPS deployment | Not provisioned; local HTTPS uses a short-lived test CA, not a publicly trusted certificate |
| Windows execution | Windows instructions/launcher supplied; tests above ran in Linux Cloud, not remotely on the user's PC |

## Evidence

See evidence/: application-check.txt, browser-tests.txt, semgrep.json, trivy-api.json, trivy-web.json, trivy-gateway.json, container-controls.txt, https-verification.json, dast-report.html, desktop.png and mobile.png. No private TLS keys, session values or real Stripe credentials are included.

The DAST scan explored 12 anonymous endpoints/assets. The informational alerts are frontend framework comment/regex heuristics, SPA discovery and responses differing by user agent/nonce. These were retained; they are not presented as vulnerabilities fixed by suppressing rules. Authenticated data/ownership/payment/review abuse cases are covered by API and two-browser tests. Scanner rules/versions are point-in-time evidence, not a security certificate.

Initial scans identified bundled npm issues, older Debian OS advisories, inline-style CSP/static-header issues and vulnerable optional gateway dependencies. Final images use a digest-pinned distroless API/web runtime plus patched non-root Nginx with injected certificates. No ignore-unfixed filter was used for final image evidence. Public hosting must use valid certificates and restricted keys; pipeline configuration does not enable hosted branch rules by itself.

The API image was built through its multi-stage Dockerfile. The initial web image was also built that way; the final CSP/header revision was compiled from final source and packaged into the same distroless runtime because this cloud's VFS Docker storage could not repeat the large build stage. Full source Docker build configuration is supplied. Final runtime images and browser behavior were verified. The download-page browser preview is separate and is not an application security check.

## Reproduce locally

Start with WINDOWS_SETUP.md and SECURE_OPERATION.md. For local encrypted tests use DEPLOYMENT.md and scripts/security-https-smoke.mjs. Keep test data separate from personal demonstration records. Do not bypass a failing check; read its error and investigate. Source/CI controls, container hardening and runtime application defenses form separate evidence areas.
