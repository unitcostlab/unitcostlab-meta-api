FROM node:24-slim AS builder

WORKDIR /app
COPY package.json package-lock.json tsconfig.json tsconfig.check.json ./
RUN npm ci --no-audit --no-fund

COPY src ./src
COPY types ./types
COPY rules ./rules
COPY scripts ./scripts
COPY workbench_kit ./workbench_kit

RUN npm install --prefix /app/workbench_kit --omit=dev --no-audit --no-fund \
  && mkdir -p /app/data \
  && npm run build \
  && (node --no-warnings dist/cli/sync-usitc-hts.js --out /app/data/htsus.sqlite || node --no-warnings dist/cli/sync-usitc-hts.js --seed-only --out /app/data/htsus.sqlite)

FROM node:24-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8787
ENV HOST=0.0.0.0

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/rules ./rules
COPY --from=builder /app/workbench_kit ./workbench_kit
COPY --from=builder /app/data ./data

RUN mkdir -p /app/data && chown -R node:node /app
USER node

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node --no-warnings -e "fetch('http://127.0.0.1:' + (process.env.ACTOR_WEB_SERVER_PORT || process.env.ACTOR_STANDBY_PORT || process.env.PORT || 8787) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--no-warnings", "dist/index.js"]
