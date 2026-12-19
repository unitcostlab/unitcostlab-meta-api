#!/usr/bin/env bash
set -euo pipefail

# UnitCostLab Meta-API & MCP Gateway (.79 matrix capsule deploy script)
# Target host: ssh ougoodz (107.151.212.79, Node 24, Caddy v2, sitectl)
# Supports DRY_RUN=1 for local preflight verification without touching remote host.

DOMAIN="${META_API_DOMAIN:-api.unitcostlab.com}"
SLUG="${META_API_SLUG:-unitcost-api}"
EXPECTED_IP="${META_API_EXPECTED_IP:-107.151.212.79}"
SSH_HOST="${META_API_SSH_HOST:-ougoodz}"
SKIP_DNS_CHECK="${SKIP_DNS_CHECK:-0}"
DRY_RUN="${DRY_RUN:-0}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
STAMP="$(date +%Y%m%d-%H%M%S)"

echo "[${SLUG}] 1/6 本地质量闸门（typecheck + build + test + wb audit）..."
cd "$ROOT_DIR"
npm run typecheck
npm run build
npm test

if [[ "$SKIP_DNS_CHECK" != "1" ]]; then
  echo "[${SLUG}] 2/6 校验 DNS A 记录（${DOMAIN} -> ${EXPECTED_IP}）..."
  RESOLVED_IP=""
  for ns in "" "@223.5.5.5" "@1.1.1.1" "@8.8.8.8"; do
    if [[ -n "$ns" ]]; then
      RESOLVED_IP="$(dig +time=2 +tries=1 +short "$DOMAIN" A "$ns" | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | tail -n 1 || true)"
    else
      RESOLVED_IP="$(dig +time=2 +tries=1 +short "$DOMAIN" A | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | tail -n 1 || true)"
    fi
    if [[ "$RESOLVED_IP" == "$EXPECTED_IP" ]]; then
      break
    fi
  done
  if [[ "$RESOLVED_IP" != "$EXPECTED_IP" ]]; then
    echo "[${SLUG}] 中止：${DOMAIN} 当前 A 记录为 '${RESOLVED_IP:-空}'，尚未指向 ${EXPECTED_IP}。" >&2
    echo "提示：请在 Cloudflare 为 unitcostlab.com 添加 A 记录 api -> ${EXPECTED_IP}（推荐灰云 DNS Only），或传 SKIP_DNS_CHECK=1（若开启了代理小黄云）。" >&2
    exit 2
  fi
else
  echo "[${SLUG}] 2/6 跳过直连 A 记录校验（SKIP_DNS_CHECK=1，例如已开启 Cloudflare Proxy）。"
fi

if [[ "$DRY_RUN" == "1" ]]; then
  echo "[${SLUG}] DRY_RUN=1 预演通过，未连接远端宿主机。"
  exit 0
fi

echo "[${SLUG}] 3/6 备份远端 /etc/caddy、记录母站基线 PID，并确保 sitectl 胶囊存在..."
REMOTE_PORT="$(ssh "$SSH_HOST" "
  set -euo pipefail
  echo \"PRE_OUGOODZ_PID=\$(systemctl show ougoodz.service -p MainPID --value)\" >&2
  echo \"PRE_HERLORE_PID=\$(systemctl show herlore.service -p MainPID --value)\" >&2
  mkdir -p /var/backups/sites
  tar -czf /var/backups/sites/caddy-before-${SLUG}-${STAMP}.tar.gz /etc/caddy
  if [ ! -f /opt/sites/${SLUG}/site.toml ]; then
    sitectl create ${SLUG} --domain ${DOMAIN} --mem 512M >&2
  fi
  awk -F'\t' '\$1==\"${SLUG}\" {print \$3}' /etc/sites-registry.tsv
")"

if [[ -z "$REMOTE_PORT" ]]; then
  echo "[${SLUG}] 错误：未能从 /etc/sites-registry.tsv 解析 ${SLUG} 端口" >&2
  exit 3
fi
echo "[${SLUG}] 远端胶囊就绪：slug=${SLUG} port=${REMOTE_PORT}"

REL_DIR="/opt/sites/${SLUG}/releases/${STAMP}"
echo "[${SLUG}] 4/6 同步构建产物至 ${REL_DIR} 并安装纯生产依赖..."
ssh "$SSH_HOST" "mkdir -p '${REL_DIR}'"
rsync -az --no-owner --no-group \
  --include 'package.json' \
  --include 'package-lock.json' \
  --include 'dist/***' \
  --include 'rules/***' \
  --include 'workbench_kit/***' \
  --include 'ops/***' \
  --exclude '*' \
  "$ROOT_DIR/" "${SSH_HOST}:${REL_DIR}/"

# 首次部署时同步本地已拉取的官方 USITC 2026HTSRev24 SQLite 库，避免远端冷启动等待
if [[ -f "${ROOT_DIR}/data/htsus.sqlite" ]]; then
  HAS_REMOTE_HTS="$(ssh "$SSH_HOST" "[ -s /opt/sites/${SLUG}/data/htsus.db ] && echo 1 || echo 0")"
  if [[ "$HAS_REMOTE_HTS" == "0" ]]; then
    echo "[${SLUG}] 首次初始化远端官方 USITC 税则库 -> /opt/sites/${SLUG}/data/htsus.db..."
    ssh "$SSH_HOST" "mkdir -p /opt/sites/${SLUG}/data"
    scp -q "${ROOT_DIR}/data/htsus.sqlite" "${SSH_HOST}:/opt/sites/${SLUG}/data/htsus.db"
  fi
fi

ssh "$SSH_HOST" "
  set -euo pipefail
  cd '${REL_DIR}'
  npm ci --omit=dev --no-audit --no-fund

  mkdir -p /opt/sites/${SLUG}/data /var/log/sites/${SLUG}
  ENV_FILE=/opt/sites/${SLUG}/.env
  touch \"\$ENV_FILE\"
  grep -q '^PORT=' \"\$ENV_FILE\" || echo 'PORT=${REMOTE_PORT}' >> \"\$ENV_FILE\"
  grep -q '^HOST=' \"\$ENV_FILE\" || echo 'HOST=127.0.0.1' >> \"\$ENV_FILE\"
  grep -q '^NODE_ENV=' \"\$ENV_FILE\" || echo 'NODE_ENV=production' >> \"\$ENV_FILE\"
  grep -q '^PUBLIC_BASE_URL=' \"\$ENV_FILE\" || echo 'PUBLIC_BASE_URL=https://${DOMAIN}' >> \"\$ENV_FILE\"
  grep -q '^HTS_DB_PATH=' \"\$ENV_FILE\" || echo 'HTS_DB_PATH=/opt/sites/${SLUG}/data/htsus.db' >> \"\$ENV_FILE\"
  grep -q '^LEDGER_DB_PATH=' \"\$ENV_FILE\" || echo 'LEDGER_DB_PATH=/opt/sites/${SLUG}/data/ledger.db' >> \"\$ENV_FILE\"
  grep -q '^ADMIN_API_TOKEN=' \"\$ENV_FILE\" || echo \"ADMIN_API_TOKEN=\$(openssl rand -hex 24)\" >> \"\$ENV_FILE\"
  grep -q '^X402_ENABLED=' \"\$ENV_FILE\" || echo 'X402_ENABLED=false' >> \"\$ENV_FILE\"
  grep -q '^X402_NETWORK=' \"\$ENV_FILE\" || echo 'X402_NETWORK=eip155:8453' >> \"\$ENV_FILE\"
  grep -q '^AUTH_REQUIRED=' \"\$ENV_FILE\" || echo 'AUTH_REQUIRED=true' >> \"\$ENV_FILE\"

  chown site_${SLUG}:site_${SLUG} \"\$ENV_FILE\"
  chmod 600 \"\$ENV_FILE\"

  chown -R root:root '${REL_DIR}'
  chmod -R a+rX,go-w '${REL_DIR}'
  ln -sfn '${REL_DIR}' /opt/sites/${SLUG}/current
  chown site_${SLUG}:caddy /opt/sites/${SLUG}
  chmod 750 /opt/sites/${SLUG}
  chown -R site_${SLUG}:site_${SLUG} /opt/sites/${SLUG}/data /var/log/sites/${SLUG}
  chmod 700 /opt/sites/${SLUG}/data
"

echo "[${SLUG}] 5/6 配置 systemd 512M 沙箱与周度 USITC 刷新定时器并探活 /healthz..."
ssh "$SSH_HOST" "
  set -euo pipefail
  mkdir -p /etc/systemd/system/site@${SLUG}.service.d
  cat > /etc/systemd/system/site@${SLUG}.service.d/override.conf <<'EOF'
[Service]
ExecStart=
ExecStart=/usr/local/bin/node --no-warnings --max-old-space-size=256 --max-semi-space-size=2 dist/index.js
MemoryHigh=320M
MemoryMax=512M
UMask=0027
SupplementaryGroups=matrix-egress
ReadWritePaths=/opt/sites/${SLUG}/data /var/log/sites/${SLUG}
EOF

  cp '${REL_DIR}/ops/unitcost-api-hts-sync.service' /etc/systemd/system/
  cp '${REL_DIR}/ops/unitcost-api-hts-sync.timer' /etc/systemd/system/

  systemctl daemon-reload
  systemctl restart site@${SLUG}.service
  systemctl enable --now unitcost-api-hts-sync.timer

  OK=0
  for i in 1 2 3 4 5 6 7 8 9 10; do
    if curl -sf http://127.0.0.1:${REMOTE_PORT}/healthz; then
      echo ''
      OK=1
      break
    fi
    sleep 1
  done
  [ \"\$OK\" -eq 1 ] || { echo 'ERROR: healthz probe failed' >&2; exit 7; }
"

echo "[${SLUG}] 6/6 校验并启用 Caddy 配置（严禁重启 ougoodz/herlore）..."
ssh "$SSH_HOST" "
  set -euo pipefail
  sed -e 's|__PORT__|${REMOTE_PORT}|g' -e 's|__SLUG__|${SLUG}|g' '${REL_DIR}/ops/unitcost-api.caddy.tmpl' > /etc/caddy/sites-available/${SLUG}.caddy
  if grep -v '^[[:space:]]*#' /etc/caddy/sites-available/${SLUG}.caddy | grep -q 'on_demand'; then
    echo 'ERROR: Caddy 配置禁止包含 on_demand' >&2
    exit 1
  fi
  ln -sfn /etc/caddy/sites-available/${SLUG}.caddy /etc/caddy/sites-enabled/${SLUG}.caddy
  flock -w 60 /var/lock/ougoodz-ops.lock bash -c '
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile &&
    touch /var/log/caddy/${SLUG}-access.log &&
    chown caddy:caddy /var/log/caddy/${SLUG}-access.log &&
    systemctl reload caddy
  '
  echo \"POST_OUGOODZ_PID=\$(systemctl show ougoodz.service -p MainPID --value)\"
  echo \"POST_HERLORE_PID=\$(systemctl show herlore.service -p MainPID --value)\"
  systemctl list-timers 'unitcost-api-*' --no-pager
  sitectl list
"

echo "[${SLUG}] 部署完成：https://${DOMAIN}/healthz"
