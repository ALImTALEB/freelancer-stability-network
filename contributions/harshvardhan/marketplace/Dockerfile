# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim@sha256:dc26ae92c9fb15cf6b1d63e20f0944b2efe0f115b20e00be48fb23fceb061c54 AS node-binary

FROM node-binary AS server-build
WORKDIR /app
COPY package*.json ./root/
COPY server ./
RUN cd root && npm ci --ignore-scripts && cd .. && npm ci && ./root/node_modules/.bin/tsc && npm prune --omit=dev && rm -rf root && npm cache clean --force && mkdir -p data/snapshots

FROM node-binary AS web-build
ENV NEXT_TELEMETRY_DISABLED=1 FSN_STANDALONE=1
WORKDIR /app
COPY package*.json ./
COPY client ./client
ARG API_URL=http://api:4100
ENV API_URL=$API_URL
RUN npm ci --ignore-scripts && npm --prefix client ci && npm --prefix client run build && npm cache clean --force

# Minimal runtime: Node plus its shared libraries and CA trust, no shell/package manager.
FROM gcr.io/distroless/cc-debian13:nonroot@sha256:cb87acc574abe719b6e5c547384defa2f7b1f24af9605d3f618cf852495d8be2 AS runtime
COPY --from=node-binary /usr/local/bin/node /usr/local/bin/node
USER 1000:1000
WORKDIR /app
ENTRYPOINT ["/usr/local/bin/node"]

FROM runtime AS api
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4100 DATABASE_PATH=/app/data/snapshots
COPY --from=server-build --chown=1000:1000 /app/package*.json ./
COPY --from=server-build --chown=1000:1000 /app/node_modules ./node_modules
COPY --from=server-build --chown=1000:1000 /app/dist ./dist
COPY --from=server-build --chown=1000:1000 /app/data ./data
EXPOSE 4100
CMD ["dist/index.js"]

FROM runtime AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3100 HOSTNAME=0.0.0.0
COPY --from=web-build --chown=1000:1000 /app/client/.next-production/standalone ./
COPY --from=web-build --chown=1000:1000 /app/client/.next-production/static ./client/.next-production/static
EXPOSE 3100
CMD ["client/server.js"]

# Patch the gateway OS dependency found during the full image scan.
FROM nginx:stable-alpine@sha256:901e593c95dc85f5a729f5765516321366ef4ac401821431d408897e95287d0a AS gateway-base
RUN apk add --no-cache 'libxslt>=1.1.43-r4'

# Optional one-shot local certificate tooling; never used as an app service.
FROM gateway-base AS tls-tools
RUN apk add --no-cache openssl && mkdir -p /certs && chown 1000:1000 /certs
USER 1000:1000
WORKDIR /certs
ENTRYPOINT ["openssl"]

FROM gateway-base AS gateway
COPY --chmod=644 nginx.conf /etc/nginx/nginx.conf
USER 1000:1000
EXPOSE 8080 8443
ENTRYPOINT ["nginx"]
CMD ["-g","daemon off;"]
