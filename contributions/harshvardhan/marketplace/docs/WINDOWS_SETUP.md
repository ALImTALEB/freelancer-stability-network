# Windows update and demonstration

## Safest installation: separate folder

1. Stop the old app with Ctrl+C and answer **Y** if asked to terminate the batch job. Keep the old folder intact. Only one copy may use ports 3100/4100.
2. Download the completed ZIP from the private handoff page and use **Extract All** into a new folder, e.g. `C:\Users\rahev\Desktop\fsn-secure`. Open the extracted `freelancer-stability-network` folder containing `package.json` and `START-WINDOWS.cmd`.
3. **Before starting the new copy**, if you want existing accounts/jobs, back up the old `server\data` folder, then copy only its `server\data\snapshots` directory into the new copy's `server\data\snapshots`. Both apps must be stopped during this copy. Do not use the historical damaged native `server\data\postgres` store. Configuration examples work without real .env files; copy old .env settings only deliberately.
4. Double-click **START-WINDOWS.cmd**. It locates Node/npm (including the portable Node 24 path from our earlier setup), installs all three package sets and starts the API/frontend. Keep the window open. Alternatively open PowerShell in this folder:

   ```powershell
   node --version
   npm.cmd ci
   npm.cmd run dev
   ```

5. Open **http://localhost:3100**. Expected terminal messages: API ready on 4100 and frontend ready on 3100. Register your own client/freelancer accounts. This local HTTP mode is separate from the encrypted HTTPS test in DEPLOYMENT.md.
6. Node 24 or later is required. If PowerShell cannot find the portable Node installed earlier, run this in the same window before npm commands:

   ```powershell
   $env:Path = "$env:LOCALAPPDATA\Programs\node-portable\node-v24.22.1-win-x64;$env:Path"
   node --version
   ```

   If that folder does not exist, install official Node.js 24 with npm. Native builds avoid standalone symlink creation; Docker builds enable standalone explicitly. Use npm.cmd without changing PowerShell execution policy.

## Fast acceptance/demo sequence

1. Register a client → fill organization/profile → post a meaningful job with required skills and budget.
2. Open an Incognito/private window and register a freelancer → set matching skills/experience/portfolio → open the job and check skill percent → apply.
3. Freelancer chooses Message client and sends a message. Client opens the job → Applicants → reviews profile/score → hires. Open **Projects & messages** in both windows and demonstrate private messages.
4. If Stripe is configured, complete freelancer test onboarding and client test checkout using PAYMENTS.md. If not, show the explicit unavailable banner and explain the integration needs a Stripe test account. Do not say the live payment test passed.
5. Client marks the assigned project completed. Both participants publish one review and inspect **My reputation**. Outsiders cannot submit reviews or view that conversation.
6. Optional operator moderation: obtain a trusted user's UUID from the signed-in `/api/auth/me` response in the browser Network tab. Set `ADMIN_USER_IDS=that-uuid` in `server/.env`, restart, then submit a job report and inspect Moderation. Do not grant privileges by email alone.

## Verification commands

```powershell
npm.cmd run check
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run audit
node scripts/security-smoke.mjs
```

Browser tests create test accounts/jobs. Use an isolated copy/data folder for checks if you do not want test records in your demonstration database. Completed test projects are deliberately retained, just like real assigned projects.

## Troubleshooting

- Port occupied: stop the earlier app instance. Do not terminate unrelated services blindly.
- Origin denied: use exactly `http://localhost:3100`, check APP_ORIGIN and restart both services. Do not disable origin protection.
- Database lock: stop the other API; wait ten seconds after an abrupt termination. Do not delete snapshots to fix a lock.
- npm missing: Node install/PATH needs fixing, not project code.
- Container alternative: install Docker Desktop, then `docker compose up --build -d --wait`. Native Node and Docker are alternatives; do not run both on the same ports.
