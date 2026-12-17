# Build context: repository root (.)
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY services/workers/package.json services/workers/package.json

RUN npm install --workspace=@bell2bite/workers

COPY services/workers/ services/workers/

RUN npm --workspace=@bell2bite/workers run build

FROM node:22-alpine AS prod-deps
WORKDIR /app

COPY package.json package-lock.json* ./
COPY services/workers/package.json services/workers/package.json

RUN npm install --omit=dev --workspace=@bell2bite/workers && npm cache clean --force

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S bell2bite && adduser -S bell2bite -G bell2bite

COPY --from=prod-deps /app/package.json ./package.json
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/services/workers/package.json ./services/workers/package.json
COPY --from=builder /app/services/workers/dist ./services/workers/dist

USER bell2bite
EXPOSE 4020

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${WORKER_PORT:-${PORT:-4020}}/health" || exit 1'

CMD ["node", "services/workers/dist/server.js"]
