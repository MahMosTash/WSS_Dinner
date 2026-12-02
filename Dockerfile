# syntax=docker/dockerfile:1

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

FROM base AS deps
# Toolchain for better-sqlite3 to compile from source when its prebuilt binary cannot be downloaded.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

# Not the standalone output: the runtime keeps the full node_modules so `prisma migrate deploy` and the tsx
# scripts (db:seed, import:participants, admin:promote) can run inside the container.
FROM base AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 \
    DATABASE_URL=file:/app/private/wss-dinner.db \
    RECEIPT_DIR=/app/private/receipts \
    CREDENTIAL_EXPORT_DIR=/app/private/credentials
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs --no-create-home nextjs
COPY --from=build --chown=nextjs:nodejs /app ./
# Created and owned here so a volume mounted on it copies this ownership on first creation and stays writable.
RUN mkdir -p private && chown nextjs:nodejs private && chmod 700 private
USER nextjs
VOLUME /app/private
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/login').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Migrations and menu sync are idempotent, so every start brings the SQLite file in the volume up to date.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run db:seed && exec npx next start"]
