FROM node:22-alpine AS base

WORKDIR /app

RUN corepack enable

#Stage 2: Install dependencies
FROM base AS deps

COPY package.json pnpm-lock.yaml ./

RUN pnpm config set ignore-scripts true && pnpm install --frozen-lockfile

#Stage 3: Build Typescript application
FROM deps AS build

COPY . .

RUN pnpm build

#Stage 4: Production image

FROM base AS production

ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml ./

RUN pnpm install --prod --frozen-lockfile

COPY --from=build /app/dist ./dist

# Non-root user
USER node

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8000/health || exit 1

CMD ["node", "dist/src/server.js"]