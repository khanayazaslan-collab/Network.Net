# NETWORK Mobil

Android için Expo Router / React Native / TypeScript uygulaması ve bağımsız Express/REST + managed MySQL backend. Kullanıcı bilgisayara bağlı olmayan mobil kullanım modelini seçmiştir. Eski yerel Flask/SQLite verileri bu projeye aktarılmamıştır.

## Çalıştırma

Platform mobil proje çalışma dizini `/home/ubuntu/networkapp`'dir. Sabit portlar Metro için 8081, API için 3000'dür. Bağımlılıklar lockfile/pnpm ile kurulur; yeni şema için `pnpm db:push`, kaynak kontrolü için `pnpm check` ve DB'ye yazmayan testler için `pnpm test` kullanılır. `pnpm dev` her iki geliştirme servisini çalıştırır. `pnpm build` backend bundle'ına ek olarak Expo web frontend'ini `web-dist` içine export eder. Production Express aynı HTTPS origin'inde API ve installable PWA sunar; web istemcisi göreli `/api/network` kullanır.

## API ve hesaplar

Uygulamanın REST sözleşmesi `shared/network.ts` içindedir. `/api/network` sunucu rotaları bearer oturumlarını veritabanında yalnızca token özetiyle tutar; parolalar async scrypt ile işlenir. Standart kayıt, süreli/tek kullanımlık davet ve gerçek e-posta onayı ister. SMTP yoksa normal kayıt/ilk e-posta tabanlı admin setup fail-closed çalışır. SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS ve SMTP_FROM korumalı form üzerinden sağlanmalıdır; değerleri kaynak/ZIP'e koymayın.

## Docka kurucu hesabı

Kullanıcı ayrıca `Docka` kurucu profilini istedi. NETWORK_OWNER_PASSWORD korumalı proje sırrı varsa backend bu hesabı yalnızca ilk kez, idempotent ve işlem kilitli biçimde oluşturur. Kaynak kodu ham parolayı içermez, otomatik ziyaretçiye yetki verilmez, mevcut sahibin değişen parolası restart'ta ezilmez. Hesap sahibi role, kaligrafik D rozeti ve bitiş tarihi olmayan owner-sourced premium entitlement ayrı alanlarda tutulur. Owner doğrulanmış bir e-posta adresi iddiası taşımadan bu özel kurulumdan giriş yapabilir; diğer hesapların e-posta onayı değişmez. Ücretli servis/anonim alan/kamera bu entitlement nedeniyle kendiliğinden açılmaz.

## Medya ve mahremiyet

Fotoğraflar sunucuda tür/boyut/çözünürlük doğrulanıp metadata'sı temizlenerek yeniden kodlanır. Kalıcı storage'e yüklenen dosya ciphertext'tir; binary medya yalnızca server erişim denetiminden sonra çözülüp gönderilir. Anahtarlar server DB'de kalır. Bu depolama tasarımı uçtan uca şifreleme veya işletmeciye karşı anonimlik değildir. Profil/gönderi görünürlüğü, bloklama, sohbet üyeliği ve mesaj alma gizliliği API'de uygulanır. Nesne storage fiziksel silme API'si vaat edilmez; soft-delete erişimi kapatır.

## Android teslim ve açık noktalar

Yayımlanmış telefon uygulaması: `https://networkapp-mxwz3qgp.manus.space`. Android Chrome'da açıp menüden “Uygulamayı yükle” veya “Ana ekrana ekle” seçilerek PWA kurulabilir; PWA offline içerik cache'lemez ve **native APK değildir**. `public/manifest.json` ile ikonlar standalone display tanımlar; service worker API/feed verisini kaydetmez. Kullanıcı proje panelinde APK derleme bölümünü göremedi; gerçek native APK halen yoktur. Android APK kaynak/config `eas.json` içinde hazırdır; release build proje panelindeki Android build akışıyla alınmalı, Sandbox içinde EAS/Gradle build çalıştırılmamalıdır. `Dockerfile` API+PWA konteynerini derler, APK üretmez. Native binary doğrulanmadan APK hazır denmez. Ayrıntılı ve sade telefon adımları `MOBIL_KURULUM.md` içindedir.

Bağımsız release için kalıcı HTTPS API bağlantısı ve backend yayını gerekir. Geçici Preview/localhost adresleri release'te kullanılmaz. Fiziksel Android cihazında fotoğraf seçici, native depolama ve link işlemleri henüz test edilmemiştir. E-posta sağlayıcısı bu oturumda yoktur. Anonim alan güvenilir yaş doğrulamasına kadar kapalıdır; görüntülü/sesli odalar, ekran paylaşımı, canlı yayın, oyunlar ve gerçek ödeme/abonelik sonraki aşamadır. Mesajlar uçtan uca şifreli değildir.
