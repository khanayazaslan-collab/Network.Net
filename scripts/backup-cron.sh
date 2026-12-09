#!/bin/sh
# NETWORK yedekleme: veritabanı dökümü + şifreli medya deposu.
#
# Sunucuda cron ile günlük çalıştırın (örnek):
#   0 3 * * * cd /srv/network && NETWORK_BACKUP_PASSWORD='...' /bin/sh scripts/backup-cron.sh >> /var/log/network-backup.log 2>&1
#
# Geri yükleme:
#   1) Yedek dosyasını çözün:  node scripts/restore.mjs yedekler/network-....sql.enc
#   2) MySQL'e yükleyin:       mysql -u network -p network < network-....sql
#   3) Depoyu açın:            tar -xzf network-...-storage.tgz -C /srv/network
#   4) Bütünlük:               node scripts/restore.mjs --verify yedekler/network-....enc
set -eu
cd "$(dirname "$0")/.."

if [ -z "${NETWORK_BACKUP_PASSWORD:-}" ]; then
  echo "[backup] UYARI: NETWORK_BACKUP_PASSWORD boş — yedek ŞİFRELENMEZ."
fi

node scripts/backup.mjs "$@"

# Yedeklerin diskte kapladığı alanı raporla (silme yapmaz).
if [ -d "${NETWORK_BACKUP_DIR:-yedekler}" ]; then
  du -sh "${NETWORK_BACKUP_DIR:-yedekler}" 2>/dev/null || true
  ls -1t "${NETWORK_BACKUP_DIR:-yedekler}" | head -5
fi
