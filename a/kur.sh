#!/usr/bin/env bash
# Sunucuda tek komutla kurulum: bash kur.sh
set -euo pipefail
cd "$(dirname "$0")"
read -rp "Docka site parolası (en az 12 karakter): " OWNER_PW
[ ${#OWNER_PW} -ge 12 ] || { echo "Parola en az 12 karakter olmalı."; exit 1; }
DB_PW="$(openssl rand -hex 16)"
printf 'DB_PASSWORD=%s\nNETWORK_OWNER_PASSWORD=%s\n' "$DB_PW" "$OWNER_PW" > .env
chmod 600 .env
sudo apt-get update -y
sudo apt-get install -y docker.io docker-compose-v2
if ! swapon --show | grep -q swapfile; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile && sudo swapon /swapfile
fi
C="sudo docker compose -f docker-compose.prod.yml"
$C build
$C --profile tools run --rm migrate
$C up -d
echo "Tünel adresi hazırlanıyor..."
for i in $(seq 1 30); do
  URL="$($C logs tunnel 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)"
  [ -n "$URL" ] && break
  sleep 3
done
echo; echo "SİTE ADRESİ: ${URL:-bulunamadı, şunu çalıştır: $C logs tunnel}"
echo "Giriş: kullanıcı Docka, parola: az önce yazdığın parola"
