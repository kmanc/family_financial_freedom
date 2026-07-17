# syntax=docker/dockerfile:1

FROM oven/bun:latest AS deps
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile

FROM oven/bun:latest AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun --bun vite build

FROM oven/bun:latest-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.output ./.output
# DB_PATH points into the mounted volume (docker-compose.yml); PORT/HOST as below.
EXPOSE 3000
CMD ["bun", "run", ".output/server/index.mjs"]
