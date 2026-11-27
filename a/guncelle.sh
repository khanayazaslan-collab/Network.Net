#!/usr/bin/env bash
# Sunucuda güncelleme: yeni dosyalar yerine kopyalandıktan sonra çalışır. .env ve veriler (volume) korunur.
set -euo pipefail
cd "$(dirname "$0")"
C="sudo docker compose -f docker-compose.prod.yml"
# Güncellemeden önce veritabanı yedeği (son 10 yedek saklanır)
mkdir -p ~/yedekler
if $C ps --status running db 2>/dev/null | grep -q db; then
  $C exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" network' > ~/yedekler/network-$(date +%Y%m%d-%H%M%S).sql || echo "Uyarı: yedek alınamadı"
  ls -1t ~/yedekler/*.sql 2>/dev/null | tail -n +11 | xargs -r rm -f
fi
$C build
$C --profile tools run --rm migrate
$C up -d
echo "Güncelleme tamam."
URL="$($C logs tunnel 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)"
echo "SİTE ADRESİ: ${URL:-bulunamadı}"
