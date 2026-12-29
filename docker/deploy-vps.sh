#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/MarsXynexis/Bradaziq.git}"
APP_DIR="${APP_DIR:-/opt/nusasupply}"

echo "[1/4] Memastikan swap 2 GB aktif untuk VPS RAM 2 GB..."
if ! swapon --show | grep -q '/swapfile'; then
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    if ! grep -q '/swapfile' /etc/fstab; then
        echo '/swapfile none swap sw 0 0' >> /etc/fstab
    fi
fi

echo "[2/4] Memastikan Docker Engine dan Docker Compose terpasang..."
if ! command -v docker >/dev/null 2>&1; then
    curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "[3/4] Membuka firewall UFW port 22, 80, dan 443..."
if command -v ufw >/dev/null 2>&1; then
    ufw allow 22/tcp
    ufw allow 80/tcp
    ufw allow 443/tcp
    ufw allow 443/udp
    ufw --force enable
fi

echo "[4/4] Menyiapkan repositori di ${APP_DIR}..."
if [ -d "${APP_DIR}/.git" ]; then
    git -C "${APP_DIR}" pull --ff-only
else
    git clone "${REPO_URL}" "${APP_DIR}"
fi

cat <<'EOF'

Bootstrap VPS selesai. Lanjutkan 3 perintah berikut di folder /opt/nusasupply:

1. Siapkan .env produksi dan generate APP_KEY langsung di host (isi APP_DOMAIN, APP_URL, DB_URL Neon, GEMINI_API_KEY, REVERB_*):
   cd /opt/nusasupply && cp .env.example .env && nano .env
   sed -i "s|^APP_KEY=.*|APP_KEY=base64:$(openssl rand -base64 32)|" .env

2. Tarik image pre-built dari GHCR dan jalankan seluruh container:
   docker compose pull && docker compose up -d

3. Jalankan migrasi DB dan seed data demo:
   docker compose exec app php artisan migrate --force
   docker compose exec app php artisan db:seed --class=DemoDataSeeder --force
EOF
