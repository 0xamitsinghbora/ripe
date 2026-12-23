# Build from the repository root, because the server imports ../shared:
#   docker build -f server/Dockerfile -t ripe-server .
FROM node:22-slim AS builder

WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci

COPY shared /app/shared
COPY server/tsconfig.json ./tsconfig.json
COPY server/src ./src
RUN npx esbuild src/index.ts src/db/migrate.ts src/plans/planWorker.ts \
  --bundle --platform=node --format=esm --outdir=dist --packages=external --sourcemap

FROM node:22-slim AS runner

WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node --from=builder /app/server/dist ./dist
COPY --chown=node:node server/drizzle ./drizzle
COPY --chown=node:node server/data/food ./data/food
# Prebuilt plan meal recipes (npm run recipes:prebuild); may hold only .gitkeep.
COPY --chown=node:node server/data/recipes ./data/recipes

RUN mkdir -p /app/server/data/photos && chown node:node /app/server/data/photos

ENV NODE_ENV=production \
    PORT=8000 \
    DATA_DIR=/app/server/data \
    RUN_MIGRATIONS_ON_BOOT=false

USER node
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Run `node dist/db/migrate.js` as a pre-deploy step before starting replicas.
CMD ["node", "dist/index.js"]
