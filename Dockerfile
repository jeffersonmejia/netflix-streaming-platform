FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@12.29.0 --activate

WORKDIR /app

# Install root & workspace dependencies with frozen lockfile
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY client/package.json ./client/package.json

RUN pnpm install --frozen-lockfile

# Copy source and build frontend
COPY src ./src
COPY client ./client

RUN pnpm --filter client build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["node", "src/server.js"]
