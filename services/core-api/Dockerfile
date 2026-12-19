# Build context: repository root (.)
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/design-tokens/package.json packages/design-tokens/package.json
COPY packages/domain/package.json packages/domain/package.json
COPY integrations/swiggy-mcp/package.json integrations/swiggy-mcp/package.json
COPY services/core-api/package.json services/core-api/package.json

RUN npm install --workspace=@bell2bite/contracts --workspace=@bell2bite/design-tokens --workspace=@bell2bite/domain --workspace=@bell2bite/swiggy-mcp --workspace=@bell2bite/core-api

COPY packages/contracts/ packages/contracts/
COPY packages/design-tokens/ packages/design-tokens/
COPY packages/domain/ packages/domain/
COPY integrations/swiggy-mcp/ integrations/swiggy-mcp/
COPY services/core-api/ services/core-api/

RUN npm --workspace=@bell2bite/contracts run build && npm --workspace=@bell2bite/design-tokens run build && npm --workspace=@bell2bite/domain run build && npm --workspace=@bell2bite/swiggy-mcp run build && npm --workspace=@bell2bite/core-api run build

FROM node:22-alpine AS prod-deps
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/design-tokens/package.json packages/design-tokens/package.json
COPY packages/domain/package.json packages/domain/package.json
COPY integrations/swiggy-mcp/package.json integrations/swiggy-mcp/package.json
COPY services/core-api/package.json services/core-api/package.json

RUN npm install --omit=dev --workspace=@bell2bite/contracts --workspace=@bell2bite/design-tokens --workspace=@bell2bite/domain --workspace=@bell2bite/swiggy-mcp --workspace=@bell2bite/core-api && npm cache clean --force

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S bell2bite && adduser -S bell2bite -G bell2bite

COPY --from=prod-deps /app/package.json ./package.json
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/packages/contracts/package.json ./packages/contracts/package.json
COPY --from=builder /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=builder /app/packages/design-tokens/package.json ./packages/design-tokens/package.json
COPY --from=builder /app/packages/design-tokens/dist ./packages/design-tokens/dist
COPY --from=builder /app/packages/domain/package.json ./packages/domain/package.json
COPY --from=builder /app/packages/domain/dist ./packages/domain/dist
COPY --from=builder /app/integrations/swiggy-mcp/package.json ./integrations/swiggy-mcp/package.json
COPY --from=builder /app/integrations/swiggy-mcp/dist ./integrations/swiggy-mcp/dist
COPY --from=builder /app/services/core-api/package.json ./services/core-api/package.json
COPY --from=builder /app/services/core-api/dist ./services/core-api/dist
COPY database/ ./database/

USER bell2bite
EXPOSE 4000

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${CORE_API_PORT:-${PORT:-4000}}/health" || exit 1'

CMD ["node", "services/core-api/dist/server.js"]
