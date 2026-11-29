FROM node:24-bookworm-slim

WORKDIR /app

# Enable the package manager compatible with this repository's pnpm v9 lockfile.
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

COPY . .

# Install the complete workspace because the API build and Drizzle schema tool
# are workspace packages in this monorepo.
RUN pnpm install --no-frozen-lockfile

ARG VITE_CLERK_PUBLISHABLE_KEY=
ARG VITE_CLERK_PROXY_URL=
ENV VITE_CLERK_PUBLISHABLE_KEY=${VITE_CLERK_PUBLISHABLE_KEY}
ENV VITE_CLERK_PROXY_URL=${VITE_CLERK_PROXY_URL}

# Vite now has safe defaults, but use explicit values for reproducible builds.
RUN PORT=5173 BASE_PATH=/ pnpm --filter @workspace/playlocal run build
RUN pnpm --filter @workspace/api-server run build

ENV NODE_ENV=production
ENV PORT=5000
ENV DEMO_MODE=true

EXPOSE 5000

# Compose waits for Postgres health before this runs. Push the schema, seed
# demo records, then start the Express server.
CMD ["sh", "-c", "pnpm --filter @workspace/db run push && pnpm --filter @workspace/api-server run start"]
