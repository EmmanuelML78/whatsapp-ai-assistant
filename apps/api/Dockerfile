# syntax=docker/dockerfile:1

# Container image for the NestJS API. The project is a pnpm monorepo, so the
# build context is the REPOSITORY ROOT, not this folder:
#
#   docker build -f apps/api/Dockerfile -t whatsapp-ai-assistant-api:local .
#
# A multi-stage build keeps the final image lean: the "build" stage has the
# toolchain and dev dependencies; the "runtime" stage ships only what runs.

# ── Build stage ───────────────────────────────────────────────────────────────
FROM node:24-slim AS build
WORKDIR /repo

# Use the same pnpm version the lockfile was written with (reproducible installs).
RUN corepack enable && corepack prepare pnpm@12.18.0 --activate

# Copy the whole workspace. .dockerignore trims node_modules, dist, .git, etc.
COPY . .

# Install only the API's dependency graph, honoring the committed lockfile.
RUN pnpm install --frozen-lockfile --filter api...

# Compile TypeScript -> apps/api/dist
RUN pnpm --filter api build

# Drop devDependencies so the runtime image carries production deps only.
RUN pnpm install --prod --frozen-lockfile --filter api...

# ── Runtime stage ─────────────────────────────────────────────────────────────
# Copy the whole /repo so pnpm's symlinked node_modules stays intact (the links
# and the store they point at move together).
FROM node:24-slim AS runtime
ENV NODE_ENV=production
# The API reads PORT and listens on it (src/main.ts), defaulting to 3000.
ENV PORT=3000

COPY --from=build /repo /repo
WORKDIR /repo/apps/api

# Run as the unprivileged "node" user the base image already ships.
USER node
EXPOSE 3000

# On boot the app runs the Drizzle migrations (src/database/database.module.ts),
# then Nest starts serving. Safe with a single instance; see k8s/README.md to
# scale past one replica.
CMD ["node", "dist/main"]
