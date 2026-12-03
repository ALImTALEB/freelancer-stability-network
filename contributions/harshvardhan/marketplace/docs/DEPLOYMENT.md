# Container deployment and local HTTPS

## Local demonstration (HTTP on loopback)

Install Docker Desktop/Engine with Compose v2. From the final project root:

```sh
docker compose up --build -d --wait
docker compose ps
```

Open http://localhost:3100 . Only web binds to the host, on loopback. API access is internal. Default RUNTIME_ENV=development permits local HTTP cookies while the frontend is a production build. This demonstrates local application/container controls; it is not an encrypted public deployment. The database named volume persists snapshots. `docker compose down` keeps it; `down -v` destroys data.

## Local HTTPS test (production cookie flags)

Generate short-lived test certificates once:

```powershell
node scripts/create-local-tls.mjs
```

The script uses OpenSSL on PATH or Git for Windows' OpenSSL. If neither exists, first build the optional helper, then rerun the script:

```powershell
docker build --target tls-tools -t freelancer-stability-network-tls-tools .
node scripts/create-local-tls.mjs
```

Existing certificates are preserved rather than overwritten. Test keys live only in `.local/certs`, are excluded from Git/build contexts/source ZIPs and are never printed. They expire after seven days. They are not publicly trusted and must not be used for a public deployment.

Then in PowerShell:

```powershell
$env:APP_ORIGIN = "https://localhost"
$env:RUNTIME_ENV = "production"
docker compose --profile https up --build -d --wait
$env:NODE_EXTRA_CA_CERTS = "$PWD\.local\certs\ca.crt"
node scripts/security-https-smoke.mjs
```

Expected: JSON with TLS verification, Secure/HttpOnly/SameSite/host-only cookies, strict production CSP, protected static assets, HSTS, Origin rejection and logout revocation all true. Node trusts only the explicitly supplied test CA in this process; TLS verification is not disabled. Browser trust of that local CA is separate, so an unconfigured browser will show a certificate warning. For a browser demonstration without that warning, use an operator-controlled domain with a valid publicly trusted certificate. Do not bypass browser warnings on a public site or turn off verification/Secure cookies.

Linux: set APP_UID/APP_GID to the owner of the mounted private key (e.g. `id -u`/`id -g`). Default is 1000:1000, matching common development users. GitHub's workflow sets its runner UID explicitly. The gateway remains non-root; API/web use UID 1000 and their own volume.

To return to local HTTP testing, clear the variables in a fresh terminal or remove them, then stop the HTTPS profile and start the default services. Do not change a public production deployment to HTTP to repair login.

## Public HTTPS hosting

Provision a Docker host with persistent storage and sufficient RAM (recommend at least 2 GB). Set DNS for a domain you control and allow inbound 80/443. Obtain/renew a trusted certificate through your hosting provider or a standard ACME/certificate service. Place its full certificate chain in `.local/certs/server.crt` and its private key in `.local/certs/server.key`, owned/readable by the configured non-root gateway UID and kept out of Git. The gateway mounts them read-only. The private key must remain access-restricted. The local-test CA/private key is unnecessary on a public host.

Set root `.env` from `.env.example`: `APP_ORIGIN=https://YOUR_DOMAIN`, `RUNTIME_ENV=production`, APP_UID/APP_GID, and optional Stripe test configuration. Start `docker compose --profile https up --build -d --wait`. Nginx terminates TLS on internal 8443, redirects HTTP to HTTPS, and proxies to the private web/API chain. It drops all capabilities, uses read-only filesystems and needs no low-port capability. Certificate renewal/reload is the operator's responsibility; reload with `docker compose --profile https exec gateway nginx -s reload` after a safe certificate update.

Verify external TLS/certificate trust, login/logout/Secure cookie flags, webhook delivery, health/restart and backups before calling deployment complete. Only one API may access the PGlite store. No public hosting account/domain/production auto-deploy credential is provisioned by this source package.

## Backups

Stop the API before copying a snapshot directory/volume. Archive the whole directory, retain an off-host encrypted access-restricted copy, then restart and check health. Restore only with explicit operator approval because newer writes can be lost. Preserve database.tar.gz and .previous; never restore from the historical damaged native PostgreSQL directory.

## Image maintenance

Node build/binary, distroless runtime and Nginx gateway images use reviewed digests. The gateway enforces the scanned libxslt security fix (at least 1.1.43-r4). Dependabot proposes digest updates; review and rescan them. API/web omit shells/package managers. The optional certificate-tools stage is only a one-shot build helper and never runs as a network application service. Scan all deployed images without hiding unfixed High/Critical findings. Do not add privileged mode or capabilities to repair startup.
