# Week 1 API

Development frontend: `http://localhost:3100`; backend: `http://localhost:4100`. The equivalent `http://127.0.0.1:3100` origin is allowed only in development. Other ports and external origins remain blocked for mutations.

Base: `/api`. JSON bodies. Responses use `{error: string}` on failure. Mutations require `Origin: http://localhost:3100` by default; use the HttpOnly `session` cookie for authenticated calls. Browser requests use same-origin Next.js proxying. No bearer token or JWT secret is required.

| Method | Path | Access / response |
| --- | --- | --- |
| GET | /health | Database health |
| POST | /auth/register | `{name,email,password,role}`; 201 profile + cookie |
| POST | /auth/login | `{email,password}`; profile + cookie |
| POST | /auth/logout | Revoke current session; 204 |
| GET | /auth/me | Authenticated own profile |
| GET | /users/:id | Authenticated; other users' emails excluded |
| PUT | /users/:id | Own profile only |
| GET | /jobs | Open jobs, `{jobs,total,page,pageSize}` |
| GET | /jobs?mine=true | Authenticated own jobs, all statuses |
| GET | /jobs/:id | Public if open, otherwise owner only |
| POST | /jobs | Client only; 201 `{id}` |
| PUT | /jobs/:id | Client owner only; `{id}` |
| DELETE | /jobs/:id | Client owner only; 204 |

Profile updates replace editable fields: `{name,bio,skills,experience,portfolio,organization}`. They cannot change email or role.

Job bodies: `{title,description,requiredSkills,category,budget,status}`. Categories: Development, Design, Writing, Marketing, Other. Statuses: open, in_progress, closed. Budget: positive USD amount, at most 1,000,000. IDs and owners are generated/resolved by the server.

Job query parameters: search, skill, category, minBudget, maxBudget, page (default 1), mine=true. Matching is intentionally absent until Week 2. Required skills are string arrays, up to 30 skills of 50 characters each. Job title: 5–150 characters. Description: 20–10,000 characters. Password: 10–128 characters. Name: 2–100 characters.

Errors: 400 validation, 401 authentication, 403 role/ownership/origin, 404 missing or non-owned job mutation, 409 duplicate email, 413 oversized body, 429 rate limit. Auth: 30 attempts/15 min/IP. API: 300 requests/min/IP. Use one API process locally; production needs a shared rate limiter before scaling.

## Complete MVP routes (2026-11-17)

All routes below require a session except the Stripe webhook. Browser POSTs require the exact configured Origin and JSON. IDs are UUIDs. Fields not listed in mutation bodies are rejected. Returned arrays are bounded; private responses use `Cache-Control: no-store`.

| Method/path | Body / access |
| --- | --- |
| GET /api/workspace | Own jobs/applications, Stripe availability, operator flag |
| GET /api/recommendations | Freelancer; top 20 scores from latest 200 open jobs |
| GET /api/jobs/:id/matches | Freelancer own score; owning client candidate scores (latest 200 profiles, top 30) |
| POST /api/jobs/:id/applications | Freelancer; `{coverLetter}` 20–3000 chars; once per open job |
| GET /api/jobs/:id/applications | Owning client; applicants and public profile fields/scores |
| POST /api/jobs/:id/hire | Owning client; `{applicationId}`; atomic exclusive assignment |
| POST /api/jobs/:id/complete | Owning client; `{}`; in-progress assigned job only |
| POST /api/conversations | `{jobId,freelancerId?}`; freelancer's application or owning client choosing an applicant |
| GET /api/conversations | Own conversation summaries |
| GET /api/conversations/:id | Participant only; latest 100 messages; optional `before` ISO timestamp for older page |
| POST /api/messages | Participant; `{conversationId,content}` 1–4000 chars |
| GET /api/users/:id/reviews | Authenticated; rating average/count and latest 100 public reviews |
| POST /api/reviews | Completed-job participant; `{jobId,rating,comment}`; 1–5 integer, 5–2000 chars, one review per participant |
| GET /api/connect/status | Freelancer; configured/ready booleans |
| POST /api/connect/onboard | Freelancer; `{}`; Stripe test account link |
| POST /api/payments | Owning client; `{jobId}`; derives immutable accepted budget, destination and participants |
| GET /api/payments/:id | Participant only; amount in integer cents and payment status |
| POST /api/payments/webhook | Raw JSON with valid Stripe signature; no session/Origin; test-only events |
| POST /api/reports | Signed in; `{jobId,reason}` 10–2000 chars |
| GET /api/admin/reports | Operator-configured trusted user UUIDs only |
| POST /api/admin/jobs/:id/moderate | Administrator; `{hidden:boolean}`; audit recorded |

Additional lifecycle rules: new jobs start open; in-progress status requires hiring. Assigned projects cannot be edited/deleted. Projects with conversations cannot be deleted. An unassigned project may be closed/reopened by its owner. Explicit completion of an assigned project sets closed + completedAt and enables reviews; simply closing an unassigned posting never does. Hidden projects are excluded from browsing/applications/recommendations. Role and owner IDs are never accepted in project/profile edits.


## Session-bound CSRF tokens

GET /api/csrf returns { csrfToken } and sets an HttpOnly csrf cookie. For mutations made with a session cookie, send the X-CSRF-Token header and retain both cookies. The server checks the header against the cookie and an HMAC bound to the current opaque session. Missing, forged and cross-session values are rejected. Fetch a fresh token after login or a server restart; the browser API helper does this before mutations. Anonymous login/registration remain subject to strict Origin validation. Stripe webhooks are outside cookie-based CSRF middleware and require Stripe signature verification.
