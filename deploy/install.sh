#!/bin/bash
set -euo pipefail

# ── Hospital Supply Management System v1.5 — Install Script ──
# Target: Ubuntu 22.04+ or Debian 12+
# Run as root or with sudo

echo "=== Hospital Supply v1.5 설치 스크립트 ==="

# 1. System packages
echo "[1/7] 시스템 패키지 업데이트..."
apt-get update -y
apt-get install -y curl gnupg2 lsb-release nginx

# 2. Node.js 20 LTS
echo "[2/7] Node.js 20 설치..."
if ! command -v node &> /dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
echo "  Node.js $(node --version)"

# 3. PostgreSQL 16
echo "[3/7] PostgreSQL 16 설치..."
if ! command -v psql &> /dev/null; then
  sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
  curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
  apt-get update -y
  apt-get install -y postgresql-16
fi
systemctl enable postgresql
systemctl start postgresql

# 4. Create DB and user
echo "[4/7] 데이터베이스 설정..."
DB_PASSWORD=$(openssl rand -hex 16)
sudo -u postgres psql -c "CREATE USER hospital WITH PASSWORD '${DB_PASSWORD}';" 2>/dev/null || true
sudo -u postgres psql -c "CREATE DATABASE hospital_supply OWNER hospital;" 2>/dev/null || true
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE hospital_supply TO hospital;"

# 5. Application setup
echo "[5/7] 애플리케이션 설정..."
APP_DIR=/opt/hospital-supply
mkdir -p $APP_DIR
useradd -r -s /bin/false hospital 2>/dev/null || true

# Generate secrets
JWT_ACCESS_SECRET=$(openssl rand -hex 32)
JWT_REFRESH_SECRET=$(openssl rand -hex 32)

cat > $APP_DIR/.env << EOF
DATABASE_URL=postgresql://hospital:${DB_PASSWORD}@localhost:5432/hospital_supply
JWT_ACCESS_SECRET=${JWT_ACCESS_SECRET}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
PORT=4000
NODE_ENV=production
BACKUP_DIR=/opt/hospital-supply/backups
EOF

chmod 600 $APP_DIR/.env
echo "  .env 파일 생성 완료 (JWT 시크릿 자동 생성)"

# 6. Nginx
echo "[6/7] Nginx 설정..."
cp deploy/nginx.conf /etc/nginx/sites-available/hospital-supply
ln -sf /etc/nginx/sites-available/hospital-supply /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# 7. Systemd service
echo "[7/7] 시스템 서비스 등록..."
cp deploy/hospital-supply.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable hospital-supply

echo ""
echo "=== 설치 완료 ==="
echo "다음 단계:"
echo "  1. 소스코드를 ${APP_DIR}에 복사"
echo "  2. cd ${APP_DIR} && npm install"
echo "  3. npx prisma migrate deploy"
echo "  4. npx prisma db seed"
echo "  5. npm run build"
echo "  6. systemctl start hospital-supply"
echo ""
echo "DB 비밀번호: ${DB_PASSWORD}"
echo "  (이 값은 ${APP_DIR}/.env에 저장되었습니다)"
