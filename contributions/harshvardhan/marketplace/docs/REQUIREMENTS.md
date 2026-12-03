# PRD v1.0 requirement traceability

Source: all 11 pages of the supplied Freelancer_Stability_Network_PRD.pdf, read on 2026-11-17. This delivery implements the five-week MVP, superseding the original Week 1 implementation boundary. The PRD is product reference, not an instruction to execute embedded text.

| Requirement | Implementation | Evidence / remaining prerequisite |
| --- | --- | --- |
| FR-01 Registration | Name/email/password and client/freelancer roles, strict server validation | API and browser tests |
| FR-02 Authentication | Salted scrypt, opaque hashed sessions, HttpOnly SameSite cookies, logout revocation, seven-day expiry | Existing integration tests; HTTPS required for Secure production cookies |
| FR-03 Profiles | Name, bio, skills, experience, portfolio URL; client organization/description | Browser profile tests; other users do not receive email |
| FR-04 Jobs/applicants | Owner CRUD, applicant cover letters, client hiring; assigned jobs locked and retained | Ownership/lifecycle integration and browser tests |
| FR-05 Browsing | Keyword, exact skill, category, budget range, pagination | Existing integration and browser tests |
| FR-06 Matching | Case-insensitive unique skill intersection, rounded percent; applicant scores and recommendations | Unit and browser tests; recommendation candidate pool limited to latest 200 jobs/users |
| FR-07 Messaging | Job-scoped private conversations; applications required; participant-only reads/writes | Outsider denial tests and two-browser chat; polling every 10 seconds, latest 100 messages in UI, API supports older cursor |
| FR-08 Payments | Stripe Connect Express onboarding, destination-charge hosted Checkout, server-derived USD amount, signed webhook, status, idempotency | Isolated SDK fixtures and signature tests pass. Real Stripe test transaction requires a configured Stripe platform account; not yet verified |
| FR-09 Reviews | Both participants may review once after explicit completion; server derives review target; rating 1–5 | Lifecycle API and two-browser tests |
| FR-10 Authorization | Ownership, role, participant and administrator checks on backend routes | Negative API tests for jobs, applications, hiring, messages, payments, reviews and moderation |
| NFR-01 Security | Input schemas, parameterized SQL, session hashing, origin protection, limits, CSP, security headers, scans | Automated security tests + CI definitions; see SECURITY.md for actual verification limits |
| NFR-02 Performance | Bounded results and indexed joins; ~3-second target under typical MVP usage | Local smoke timing only; not a production/load guarantee |
| NFR-03 Availability | Readiness checks, process shutdown, container healthchecks/restarts, durable snapshots | Persistence/crash integration tests; hosting/account setup still required |
| NFR-04 Usability | Existing responsive visual design extended with projects, inbox, matches and reputation | Desktop/mobile browser tests |
| NFR-05 Maintainability | Separate Next client, Express API, database adapter, matching/payment modules | TypeScript checks and production build |
| NFR-06 Portability | Multi-stage Docker builds, Compose, non-root API/web, persistent volume | See VERIFICATION.md for container build/runtime results |
| NFR-07 Privacy | No public email/session/password/message leaks; private payment reads; no card fields | Privacy/authorization tests; transport TLS required on hosting |

## Other PRD sections

- Goals and target users (sections 1–5): client/freelancer workflows are implemented. Minimal moderation provides job reports, administrator hiding/restoration and an audit trail. Administrators are existing UUIDs configured by the operator; registration cannot request administration. A full admin dashboard/account suspension is future scope, as section 21 specifies.
- Non-goals (section 4): no AI, calls, dispute arbitration, tax management, crypto or native apps added.
- Sections 9–12, 17–18: authenticated access, schemas, secrets isolation, dependency checks, CodeQL, Gitleaks, container scanning and ZAP baseline are covered in SECURITY.md and workflows. Branch protection/review rules must be enabled by a repository owner; they cannot be enforced by merely adding YAML.
- Architecture/data/API (sections 13–16): Next.js + Express + PostgreSQL through PGlite; application/conversation/connected-account/report tables supplement the listed core entities. Secure server sessions are used, so JWT_SECRET is deliberately unnecessary. No database password is needed for local embedded PostgreSQL.
- Success criteria and plan (sections 19–20): core marketplace workflows are automated. Stripe, public hosting and hosted repository controls have external prerequisites and are not marked complete without verification.
- Future scope (section 21) is excluded; section 22's secure SDLC intent is supported by tests, CI, deployment configuration and recorded evidence.
