FROM node:24-slim AS builder

WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund

COPY src ./src
COPY types ./types
COPY rules ./rules
COPY workbench_kit/index.mjs workbench_kit/package.json ./workbench_kit/
COPY workbench_kit/vendor ./workbench_kit/vendor

RUN npm install --prefix /app/workbench_kit --omit=dev --no-audit --no-fund \
  && mkdir -p /app/data \
  && npm run build \
  && node --no-warnings dist/cli/sync-usitc-hts.js --full --out /app/data/htsus.sqlite

FROM node:24-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8787
ENV HOST=0.0.0.0
ENV UNITCOSTLAB_MATRIX_GROUP=devops-software
ENV UNITCOSTLAB_ENABLED_TOOLS=audit_oss_package_health,check_citation_freshness,academic_citation_integrity,app_market_review_triage,ai_site_readiness_audit

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/rules ./rules
COPY --from=builder /app/workbench_kit ./workbench_kit
COPY --from=builder /app/data ./data

# Runtime secrets are injected by the platform, never copied into an image.
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node --no-warnings -e "fetch('http://127.0.0.1:' + (process.env.ACTOR_WEB_SERVER_PORT || process.env.ACTOR_STANDBY_PORT || process.env.APIFY_CONTAINER_PORT || process.env.PORT || 8787) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--no-warnings", "dist/index.js"]
