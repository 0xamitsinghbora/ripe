# Build from the repository root, because the server imports ../shared:
#   docker build -f server/Dockerfile -t ripe-server .
FROM node:22-slim

WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

COPY shared /app/shared
COPY server/src ./src
COPY server/drizzle ./drizzle
COPY server/data/food ./data/food
# Prebuilt plan meal recipes (npm run recipes:prebuild); may hold only .gitkeep.
COPY server/data/recipes ./data/recipes

ENV NODE_ENV=production \
    PORT=8000 \
    DATA_DIR=/app/server/data
EXPOSE 8000
# Photos are written under DATA_DIR/photos: mount a volume there.
CMD ["npx", "tsx", "src/index.ts"]
