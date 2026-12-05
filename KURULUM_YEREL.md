# NETWORK — kendi bilgisayarında çalıştırma

Bu proje Manus'ta geliştirildi. Manus'un sunucusu, veritabanı ve dosya depolaması bu pakette yok; aşağıdaki adımlarla hepsi kendi bilgisayarında çalışır. Yeni kullanıcı kaydı, e-posta doğrulaması için SMTP hesabı gerektirir.

## Neler çalışır, neler çalışmaz

- Çalışır (kodda var, burada çalıştırılarak denenmedi): Docka sahip hesabıyla giriş, gönderi (metin/fotoğraf/video), keşfet, takip, bire bir sohbet, bildirme/engelleme, moderatör ekleme, görsel sayfa düzenleyici, X benzeri profil (kapak + avatar, kırpma), sağ üstte "önceki sekmeye dön" düğmesi, sesli/görüntülü odalar (web).
- SMTP ayarlanana kadar çalışmaz: Yeni üyelerin hesap açması ve e-posta doğrulaması.
- Çalışır: Docka'nın açtığı moderatör hesapları kullanıcı adıyla girer.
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
3. `.env.example` dosyasını kopyalayıp adını `.env` yap. `NETWORK_OWNER_PASSWORD` satırına kendi Docka parolanı (en az 12 karakter), `SMTP_USER`/`SMTP_FROM` alanlarına gönderen Gmail adresini ve `SMTP_PASS` alanına Google uygulama parolanı yaz. `SMTP_HOST` ve `SMTP_PORT` Gmail için hazırdır. `NETWORK_EMAIL_CODE_SECRET` için Node.js ile rastgele 32 baytlık bir anahtar üretip değerini ekle; bu anahtarı sonraki çalıştırmalarda değiştirme.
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

> Web ve mobil geliştirme ayrı portlardadır: web/API 3000, mobil Metro 8081. Windows'ta web/API'yi `localhost.cmd`, mobil geliştirmeyi `mobile_windows.cmd` başlatır. `pnpm dev` mobil Metro'yu çalıştırır. Ayrıntılar için `WEB_MOBIL_GELISTIRME.md` dosyasına bak.

## Notlar

- Fotoğraflar `data/storage` klasörüne **şifreli** yazılır (anahtarlar veritabanındadır). Yedek alacaksan hem MySQL'i hem bu klasörü yedekle.
- Docka hesabı yalnızca veritabanında hiç sahip yokken, ilk açılışta oluşturulur. Parolayı sonradan `.env`'de değiştirmek mevcut hesabı değiştirmez.
- Telefondan denemek için bilgisayarla aynı Wi-Fi'deyken `http://BILGISAYAR-IP:3000` açılabilir; ancak PWA kurulumu ve güvenli çerezler için gerçek bir HTTPS adresi gerekir. İnternete açmak için bir sunucuya `Dockerfile` ile yayınlayıp `NETWORK_PUBLIC_URL`'i ayarla.
- `.env` içindeki `SMTP_USER`, `SMTP_PASS` ve `SMTP_FROM` alanlarını Gmail adresin ve Google uygulama parolanla doldur. `SMTP_HOST=smtp.gmail.com` ve `SMTP_PORT=465` hazırdır. Uygulama parolası normal Google parolan değildir; Google hesabında 2 adımlı doğrulamayı etkinleştirip bir uygulama parolası üret. `NETWORK_EMAIL_CODE_SECRET` kod özetlerini güvenle doğrulamak için gereklidir ve kalıcı kalmalıdır.
- Üyeye e-postayla 6 haneli, 10 dakika geçerli tek kullanımlık kod gönderilir. Aynı kod web ve mobil doğrulama ekranında e-posta adresiyle birlikte girilir; yeniden kod gönderildiğinde eski kod iptal olur.
- Web/API adresin HTTPS ise `NETWORK_PUBLIC_URL` değerini ekle; doğrulama e-postalarında bağlantı kullanılır. Bu değer yoksa uygulama tek kullanımlık kod gönderir.

## Son eklenen web özellikleri ve sınırları

- **Video paylaşımı:** MP4/WebM, en fazla 25 MB. Videolar yeniden kodlanmaz; konum gibi gömülü bilgiler silinmez (fotoğraflarda silinir).
- **Profil:** Kapak 3:1, avatar 1:1; web'de seçtikten sonra sürükleyip yakınlaştırarak kırpılır.
- **Odalar:** Web'de "Odalar" sekmesi. Kamera/mikrofon izni odaya girerken istenir, reddedersen "yalnızca dinleyerek katıl" seçeneği var. En fazla 6 kişi, görüşme tarayıcılar arası doğrudan (WebRTC). Yalnızca STUN var, TURN yok: bazı ağlarda bağlantı kurulamayabilir. Kamera/mikrofon yalnızca `localhost` veya HTTPS adreslerinde çalışır (başka bir bilgisayardan `http://IP:3000` ile açarsan tarayıcı izin vermez).
- Oda durumu bellektedir; sunucu yeniden başlarsa odalar kapanır.
- İki gerçek cihaz arasında ses/görüntü, bu pakette hiç denenmedi.
