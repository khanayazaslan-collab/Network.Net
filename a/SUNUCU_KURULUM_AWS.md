# AWS (EC2) üzerinde kurulum — basit anlatım

Bu yöntem alan adı gerektirmez: sitenin HTTPS adresini Cloudflare'in ücretsiz tüneli üretir.
Sunucuya dışarıdan yalnızca SSH (yalnızca senin IP'n) açılır.

1. EC2 > Launch instance: Ubuntu Server 24.04, "Free tier eligible" etiketli tip, 20 GB disk, yeni key pair (.pem indir).
   Güvenlik grubunda yalnızca SSH (22) ve kaynak "My IP".
2. Windows PowerShell: `scp -i anahtar.pem network-toparlanmis.zip ubuntu@SUNUCU_IP:~`
3. `ssh -i anahtar.pem ubuntu@SUNUCU_IP`
4. Kurulum: `sudo apt update && sudo apt install -y unzip docker.io docker-compose-v2`
5. (1 GB RAM'li makinede) swap: `sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile`
6. `unzip -q network-toparlanmis.zip && cd a && cp sunucu.env.example .env && nano .env` (iki parolayı yaz, Ctrl+O, Enter, Ctrl+X)
7. `sudo docker compose -f docker-compose.prod.yml build`  (birkaç dakika sürer)
8. `sudo docker compose -f docker-compose.prod.yml --profile tools run --rm migrate`
9. `sudo docker compose -f docker-compose.prod.yml up -d`
10. Adresi bul: `sudo docker compose -f docker-compose.prod.yml logs tunnel | grep trycloudflare`
11. O adresi aç, `Docka` + .env'deki NETWORK_OWNER_PASSWORD ile gir.

Notlar: Tünel adresi, tünel yeniden başlayınca (ör. sunucu yeniden başlarsa) değişir; 10. adımla yenisini bul.
Düz `http://SUNUCU_IP:3000` çalışmaz (site HTTPS bekler). Free plan 6 ay sonra veya kredi bitince hesabı kapatır.
