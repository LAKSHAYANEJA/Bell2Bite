# Build context: repository root (.) or apps/web
FROM node:22-alpine AS partner-builder
WORKDIR /app/apps/partner-web
COPY apps/partner-web/package.json apps/partner-web/package-lock.json* ./
RUN npm ci
COPY apps/partner-web/ ./
RUN npm run build

FROM node:22-alpine AS builder
WORKDIR /app/apps/web

ARG NEXT_PUBLIC_CORE_API_URL=https://bell2bite-core-api-zd2i5ijpdq-uc.a.run.app
ARG NEXT_PUBLIC_ALLOW_DEMO_AUTH=false
ENV NEXT_PUBLIC_CORE_API_URL=${NEXT_PUBLIC_CORE_API_URL}
ENV NEXT_PUBLIC_ALLOW_DEMO_AUTH=${NEXT_PUBLIC_ALLOW_DEMO_AUTH}
ENV NEXT_TELEMETRY_DISABLED=1

COPY apps/web/package.json apps/web/package-lock.json* ./
RUN npm ci

COPY apps/web/ ./
COPY --from=partner-builder /app/apps/web/public/partner ./public/partner
RUN npm run typecheck && npm run build && \
    if [ ! -f /app/apps/web/.next/standalone/server.js ] && [ -f /app/apps/web/.next/standalone/apps/web/server.js ]; then \
      cp -r /app/apps/web/.next/standalone/apps/web/. /app/apps/web/.next/standalone/; \
    fi && \
    test -f /app/apps/web/.next/standalone/server.js

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -S bell2bite && adduser -S bell2bite -G bell2bite

COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./.next/static
COPY --from=builder /app/apps/web/public ./public

USER bell2bite
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${PORT:-3000}/api/config" || exit 1'

CMD ["node", "server.js"]
