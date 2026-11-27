# NETWORK — kendi bilgisayarında çalıştırma

Bu proje Manus'ta geliştirildi. Manus'un sunucusu, veritabanı ve dosya depolaması bu pakette yok; aşağıdaki adımlarla hepsi kendi bilgisayarında çalışır. **E-posta (SMTP) gerekmez.**

## Neler çalışır, neler çalışmaz

- Çalışır (kodda var, burada çalıştırılarak denenmedi): Docka sahip hesabıyla giriş, gönderi (metin/fotoğraf/video), keşfet, takip, bire bir sohbet, bildirme/engelleme, moderatör ekleme, görsel sayfa düzenleyici, X benzeri profil (kapak + avatar, kırpma), sağ üstte "önceki sekmeye dön" düğmesi, sesli/görüntülü odalar (web).
- Çalışmaz: Normal üyelerin e-postayla kayıt olması (SMTP yok, bilerek kapalı). Docka'nın açtığı moderatör hesapları kullanıcı adıyla girer.
- Yok: Android APK (hiç üretilmedi), canlı Manus verileri (eski kullanıcı/gönderiler bu paketle gelmez).

## Gerekenler

1. **Node.js 22 LTS** — https://nodejs.org
2. **Docker Desktop** (MySQL için en kolay yol) — https://www.docker.com/products/docker-desktop  
   Docker istemezsen kendi MySQL 8 / MariaDB sunucunu kullan ve `.env` içindeki `DATABASE_URL`'i ona göre yaz.

## Adımlar (Windows)

1. Zip'i bir klasöre çıkar.
2. Klasörde terminal aç ve veritabanını başlat:
   ```
   docker compose up -d
   ```
3. `.env.example` dosyasını kopyalayıp adını `.env` yap. İçinde **`NETWORK_OWNER_PASSWORD`** satırına kendi Docka parolanı yaz (en az 12 karakter). Başka bir şeyi değiştirmen gerekmez.
4. `run_windows.cmd` dosyasına çift tıkla. Sırayla bağımlılıkları kurar, veritabanı tablolarını oluşturur, derler ve başlatır (ilk seferde birkaç dakika sürer).
5. Tarayıcıda **http://localhost:3000** aç. Kullanıcı adı `Docka`, parola `.env`'deki parola.

Elle çalıştırmak istersen:
```
corepack enable
corepack prepare pnpm@9.12.0 --activate
pnpm install --frozen-lockfile
pnpm exec drizzle-kit migrate
pnpm build
pnpm start
```

> `pnpm dev` (8081 + 3000) web arayüzünde API'ye ulaşamaz, çünkü web istemcisi API'yi aynı adresten bekler. Kendi bilgisayarında kullanmak için yukarıdaki build + start yöntemini kullan.

## Notlar

- Fotoğraflar `data/storage` klasörüne **şifreli** yazılır (anahtarlar veritabanındadır). Yedek alacaksan hem MySQL'i hem bu klasörü yedekle.
- Docka hesabı yalnızca veritabanında hiç sahip yokken, ilk açılışta oluşturulur. Parolayı sonradan `.env`'de değiştirmek mevcut hesabı değiştirmez.
- Telefondan denemek için bilgisayarla aynı Wi-Fi'deyken `http://BILGISAYAR-IP:3000` açılabilir; ancak PWA kurulumu ve güvenli çerezler için gerçek bir HTTPS adresi gerekir. İnternete açmak için bir sunucuya `Dockerfile` ile yayınlayıp `NETWORK_PUBLIC_URL`'i ayarla.
- İleride SMTP kurarsan `.env`'deki `SMTP_*` satırlarını doldurmak yeterli; normal üye kaydı o zaman açılır.

## Son eklenen web özellikleri ve sınırları

- **Video paylaşımı:** MP4/WebM, en fazla 25 MiB. Videolar yeniden kodlanmaz; konum gibi gömülü bilgiler silinmez (fotoğraflarda silinir).
- **Profil:** Kapak 3:1, avatar 1:1; web'de seçtikten sonra sürükleyip yakınlaştırarak kırpılır.
- **Odalar:** Web'de "Odalar" sekmesi. Kamera/mikrofon izni odaya girerken istenir, reddedersen "yalnızca dinleyerek katıl" seçeneği var. En fazla 6 kişi, görüşme tarayıcılar arası doğrudan (WebRTC). Yalnızca STUN var, TURN yok: bazı ağlarda bağlantı kurulamayabilir. Kamera/mikrofon yalnızca `localhost` veya HTTPS adreslerinde çalışır (başka bir bilgisayardan `http://IP:3000` ile açarsan tarayıcı izin vermez).
- Oda durumu bellektedir; sunucu yeniden başlarsa odalar kapanır.
- İki gerçek cihaz arasında ses/görüntü, bu pakette hiç denenmedi.
