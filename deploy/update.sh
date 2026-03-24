#!/bin/bash
set -euo pipefail

APP_DIR="/opt/hospital-supply"

echo "=== 병원 소모품 관리 시스템 업데이트 ==="
echo "시작: $(date)"

cd ${APP_DIR}

# Pull latest
git pull origin main

# Install dependencies
npm ci --production

# Run migrations
npx prisma migrate deploy

# Build
npm run build

# Restart service (5-10 seconds downtime)
sudo systemctl restart hospital-supply

echo "업데이트 완료: $(date)"
echo "서비스 상태:"
sudo systemctl status hospital-supply --no-pager
