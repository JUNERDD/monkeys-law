# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1: Build Monorepo (multiplayer service and simulation dependencies)
# ---------------------------------------------------------------------------
FROM node:24-slim AS builder

WORKDIR /app

RUN npm install -g pnpm@12.21.0

# Copy workspace manifests first for layer caching
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/engine/package.json packages/engine/
COPY packages/sandbox/package.json packages/sandbox/
COPY packages/compiler/package.json packages/compiler/
COPY apps/server/package.json apps/server/

RUN pnpm install --frozen-lockfile

# Copy workspace sources (node_modules, dist, .env, sqlite excluded via .dockerignore)
COPY packages/ packages/
COPY apps/server/ apps/server/

RUN pnpm exec turbo run build --filter=@monkeys-law/server

# Prune devDependencies for minimal runtime footprint
RUN pnpm prune --prod

# ---------------------------------------------------------------------------
# Stage 2: Minimal Non-Root Production Runtime (Node 24 + SQLite + QuickJS)
# ---------------------------------------------------------------------------
FROM node:24-slim AS runner

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    TRUST_PROXY=0 \
    ALLOW_LOCAL_OLLAMA=false \
    ALLOW_CUSTOM_LLM_BASE_URL=false \
    PLATFORM_DAILY_COMPILES_PER_IP=24 \
    PLATFORM_DAILY_COMPILE_CAP=500 \
    BYOK_MATCH_COMPILE_CAP=12 \
    DECKS_DB_PATH=/app/data/decks.sqlite

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules

# Copy ONLY compiled dist/, package.json, and prod node_modules per workspace package (ZERO src/ or __tests__/)
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/node_modules ./packages/shared/node_modules

COPY --from=builder /app/packages/engine/package.json ./packages/engine/package.json
COPY --from=builder /app/packages/engine/dist ./packages/engine/dist
COPY --from=builder /app/packages/engine/node_modules ./packages/engine/node_modules

COPY --from=builder /app/packages/sandbox/package.json ./packages/sandbox/package.json
COPY --from=builder /app/packages/sandbox/dist ./packages/sandbox/dist
COPY --from=builder /app/packages/sandbox/node_modules ./packages/sandbox/node_modules

COPY --from=builder /app/packages/compiler/package.json ./packages/compiler/package.json
COPY --from=builder /app/packages/compiler/dist ./packages/compiler/dist
COPY --from=builder /app/packages/compiler/node_modules ./packages/compiler/node_modules

COPY --from=builder /app/apps/server/package.json ./apps/server/package.json
COPY --from=builder /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/server/public/site ./apps/server/public/site

RUN mkdir -p /app/data && chown -R node:node /app/data

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/server/dist/index.js"]
