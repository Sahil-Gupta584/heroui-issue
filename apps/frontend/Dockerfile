# Optimized Turborepo Dockerfile (scope: frontend)
FROM node:22-alpine AS base
WORKDIR /app
RUN npm i -g turbo@^2

FROM base AS pruner
COPY . .
RUN turbo prune --scope=frontend --docker

FROM base AS builder
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/package-lock.json ./package-lock.json
COPY --from=pruner /app/out/full/ ./
RUN npm ci

# Optional client-bundled value. Pass with:
# docker build --build-arg VITE_MIXPANEL_SECRET=...
ARG VITE_MIXPANEL_SECRET=""
ENV VITE_MIXPANEL_SECRET=$VITE_MIXPANEL_SECRET

# Prisma client generation needs DATABASE_URL at codegen time; no connection is made.
ENV DATABASE_URL=postgresql://x
RUN bun run db:generate -w @repo/database

RUN bun run build -w frontend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/database ./packages/database
COPY --from=builder /app/apps/frontend ./apps/frontend

CMD ["sh", "-c", "cd apps/frontend && npx tsx scripts/validate-env.ts && cd ../../packages/database && npx prisma migrate deploy && cd ../../apps/frontend && node .output/server/index.mjs"]
