# NETWORK Mobil beta — release notları

Bu kaynak paketi Expo 57 / React Native 0.86 starter'ına dayanır. Android applicationId ve deep-link scheme proje ilk oluşturulduğunda verilen değerlerle korunmuştur. Launcher/splash/fav ikonları özgün NETWORK işaretine dönüştürülmüştür; fotoğraf seçici Expo 57'nin native uyumlu sürümüne sabitlenmiştir. Kamera, yüz doğrulama, mikrofon ve push bildirimleri bu sürümün işlevi değildir; bu izinler istenmez.

Android APK için `eas.json` içindeki preview/production build type `apk` olarak tanımlıdır. Native release build burada sandbox içinde çalıştırılmamıştır; proje panelindeki Android build bölümü kullanıcıya görünmediğinden APK henüz üretilmemiştir. Android telefonda fiziksel APK testi henüz yapılmamıştır.

Kullanıcı SMTP ayarının bulunmadığını söyledi. E-posta gönderimi yapılandırılmadan gerçek kayıt/onay ve ilk yönetici kurulumu kapalı kalır; doğrulama atlanmaz. Anonim alan, ödeme/abonelik ve sesli/görüntülü/oyun/canlı yayın özellikleri bu beta kapsamı dışındadır. Bu not, APK çıktısının veya bağımsız sunucunun hazır olduğu iddiası değildir.

## Son kaynak kontrolleri

Docka kurucu hesabı yönetilen DB’de oluşturuldu; yeni korumalı parolayla gerçek HTTP login testi başarılı. Owner/admin-editor role ve süresiz owner premium kaydı vardır. 44 test geçti, TypeScript ve temiz pnpm lockfile ile backend/Web derlemesi başarılı, Expo Web export tamamlandı. E-posta linklerinin query anahtarları, yönetici davet kodunu bir kez paylaşma, pre-auth sunucu bağlantısı, native fotoğraf base64 ve owner moderasyon/sohbet preview kontrolleri son incelemede düzeltildi.

## Telefonda hemen deneme — PWA

Kullanıcı, proje panelinde APK build bölümünü göremediğini ve ekstra hesap/araç gerektirmeden hemen kurup denemek istediğini söyledi. Üretim backend'i aynı zamanda Expo web/PWA build'ini kökte sunacak şekilde güncellendi: `https://networkapp-mxwz3qgp.manus.space`. Android Chrome'da açın ve menüden “Uygulamayı yükle” veya “Ana ekrana ekle”yi seçin. Bu, ağ üzerinden çalışan bir web uygulamasıdır ve offline kişisel veri cache'lemez; **native APK çıktısı değildir**. PWA build’i 6 Kasım 2026’da 849dec2cbed6b5ef411451bd9941082eb3b3b615 sürümü ile başarılı yayımlandı; root/login/manifest/worker/icon canlı HTTP kontrolleri ve tarayıcı login ekranı render kontrolü geçti.


## Temiz dağıtım derlemesi düzeltmesi

İlk PWA container build'i `react-native-css-interop/jsx-runtime` import'unu temiz pnpm ağacında bulamadığı için başarısız oldu; eski API yayını hizmet vermeye devam etti. Yerel starter ağacında dolaylı/hoist edilmiş runtime bulunuyordu. NativeWind Babel dönüşümünün uygulama dosyalarına doğrudan eklediği JSX import'u için `react-native-css-interop` 0.2.1 açık üretim bağımlılığı olarak sabitlendi. `scripts/check-clean-build.sh` ile node_modules/secrets olmadan izole kaynak+lockfile'dan gerçek Expo web build'i kontrol edilir. Yeni unit test bu direct runtime bağımlılığının tekrar kaldırılmasını yakalar.

## Docka giriş ve ana ekran yükleme — 6 Kasım 2026

Kullanıcı güvenli kartta yeni sahip parolası seçti. Sır yalnızca hash edilerek mevcut Docka hesabına uygulandı; önceki Docka oturumları/reset tokenları iptal edildi; profil/rol/entitlement korunmuştur. Parola environment değerinin değiştirilmesi mevcut seed hesabını kendiliğinden değiştirmediğinden bu bir açık, tek seferlik hesap güncellemesidir; startup'ta parola override eklenmedi.

`/install` ekranı gerçek Chrome beforeinstallprompt olayını yalnızca kullanıcı tıklamasıyla açar; olay yoksa üç kısa ana ekran kurulum adımını gösterir. `appinstalled` veya standalone display dışında kuruldu iddiası verilmez; APK değildir açıklaması görünür. Network-only service worker fetch handler kişisel veri/Cache Storage eklemez. Giriş ekranından kurulum bağlantısı vardır. 44 test, TypeScript ve 30 route Expo web export geçmiştir. Önceki domain'de reserved metadata 404 not_found ve tüm path'lerde Manus Space 404 gözlendi; yeniden yayın tamamlandıktan sonra gerçek mobil boyutlu browser login kontrolü yapılacaktır.

## Tarayıcı girişinin asıl engeli — CORS

Yeni parolayla çıplak API login isteği HTTP 200 verdi; tarayıcının `Origin` başlığıyla aynı istek HTTP 403 `origin_not_allowed` üretti. Starter CORS listesi yalnızca Expo preview originlerini kabul ediyordu; yayımlanan web app origininin kendi API'sine POST'u reddediliyordu. `tests/cors.test.ts` aynı-origin POST regresyonu fix öncesi 403 ile başarısız oldu, ardından geçti. Production TLS-termination host-match testi de eklendi. CORS yalnızca tam origin-authority/Host eşleşmesini (public HTTPS veya loopback HTTP) veya mevcut açık preview izin listesini kabul eder; arbitrary cross-site origin kabul edilmez. 46 test + TypeScript + 30 route production web export geçti. Kaynak 29d545c33ac37ece4d1cc8f976e44f88daffb5fe canlıya gönderildi; başarı iddiası gerçek tarayıcı form testi sonrası yapılmalıdır.

## 8 Kasım 2026 — web moderator ve görsel düzenleyici kaynak sürümü

Docka'ya özel moderator hesap oluşturma, ayrı izinler, özel görevli rozetleri; taslak/yayın/geri alma config'i ve profesyonel beyaz/kırmızı/lacivert ortak tema eklendi. Web düzenleyicide güvenli reklam yer tutucu/buton/görsel/ayraç/boşluk blokları ve masaüstü/360px önizleme var. Çekirdek sosyal UI ve auth/gizlilik kısıtları korunuyor; mobil yerleşime web blokları uygulanmıyor.

Kontroller: TypeScript başarılı; 70 test geçti, starter OAuth testi önceki gibi atlandı. `pnpm build` API+Expo web çıktılarını `/admin/design` ve `/admin/moderators` dahil üretti. Unit testler managed DB'ye kullanıcı/moderator test verisi eklemedi. Moderator güncellemesi tüm alanları doğrular ve tek transaction ile izin/rozet/durum değiştirir; devre dışı hesap oturumları iptal edilir. Tasarım medya referansları yalnızca design-purpose ve sahibine ait ya da mevcut tasarımda paylaşılmış görseller olabilir. Uzun tekrar ID'deki client sonsuz döngü ve varsayılan buton `/(tabs)` route hatası giderildi. Sunucu palette contrast, sabit font/ikon seçenekleri ve güvenli URL doğrulaması yapar.

Migration 0003 uygulandı: mevcut role/purpose enum değerlerine ekleme ve iki yeni tablo; DROP/DELETE yok. Yeni moderator hesabı fixtures olarak oluşturulmadı. Kaynak ZIP sırları ve gerçek DB/oturumları içermez. Bu kayıt tek başına yeni kodun canlıya yayınlandığını veya APK üretildiğini göstermez; teslimde checkpoint/yayın durumu ayrıca belirtilir.

### Son read-only inceleme düzeltmeleri

Geçerli moderatorlar Keşfet sorgusuna e-posta onayını atlamadan görevli istisnasıyla dahil edildi; kullanıcı adıyla arama eklendi. Devre dışı yükleyenin yayınlı site tasarım görselleri kullanılabilir kalır; kişisel gönderi/avatar/kapaklar hâlâ aktif hesap ve görünürlük denetiminden geçer. Sahibi kendi henüz ilişkilendirilmemiş rozetini, tasarım yetkili yükleyen de henüz taslağa kaydetmediği görselini önizleyebilir; diğer üyeye açık değildir. Harici bağlantılar ortak `DESIGN_EXTERNAL_HOSTS` kesin alan listesine bağlandı. Web kurulum manifesti/metası ve native kaynak splash zeminleri yeni palete getirildi; web theme-color yayınlı tema ile yenilenir. Native launcher/splash runtime tasarım düzenleyiciden değişmez, yeni derleme gerekir. Sonuç: **72 test başarılı, 1 starter OAuth testi atlandı**, TypeScript ve tam API/web build başarılı. Yeni kod yayını ayrıca onay gerektirir.

## Manus dışına taşıma — yerel çalıştırma uyarlaması

Manus kredisi bittikten sonra proje Manus dışında çalışacak şekilde uyarlandı: `server/storage.ts` Forge yapılandırması yoksa şifreli nesneleri `LOCAL_STORAGE_DIR` (varsayılan `data/storage`) altına yazar/okur (`storageRead`, `media.ts` bunu kullanır); `start` betiği Windows için `cross-env` kullanır; `.env.example`, `docker-compose.yml`, `KURULUM_YEREL.md` ve yeni `run_windows.cmd` eklendi; `tests/backend-storage-local.test.ts` eklendi. Bu değişiklikler internet erişimi olmayan bir ortamda yapıldı: `pnpm check/test/build` çalıştırılmadı, yerel çalıştırma doğrulanmadı.

## Manus ekran görüntülerindeki son görevin yeniden yazımı (kaynak zip bu görevden önceydi)

Eklenenler: web kaydırma düzeltmesi (`app/+html.tsx`), web'de metin/resim/video paylaşımı (`mediaKind`, `NetworkVideo`, video doğrulaması `server/network/media.ts`), X benzeri `ProfileHero` ve görünür kapak, web kırpma (`ImageCropper.web.tsx`, avatar 1:1 / kapak 3:1), sağ üst "önceki sekmeye dön" düğmesi, sesli/görüntülü odalar (`server/network/rooms.ts`, `app/(tabs)/rooms.tsx`, `app/room/[id].web.tsx`, WebRTC mesh + HTTP polling sinyalleşme). Yeni testler: `backend-video`, `backend-rooms`. Hiçbiri çalıştırılmadı (`pnpm check/test/build` yapılamadı); ilk çalıştırmada TypeScript/derleme hataları çıkabilir. "Manus ile yapıldı" rozeti platform tarafından eklenir, bu kodda yoktur.

## Hareketli GIF / WebP desteği

Avatar 10 MiB, kapak 25 MiB; premium/yönetici hesaplar avatar ve kapakta GIF/animasyonlu WebP yükleyebilir (sunucuda animasyonlu WebP'e yeniden kodlanır). Paylaşımlarda herkes GIF/animasyonlu WebP paylaşabilir. Web'de avatarın üzerine gelince hareket oynar, profil sayfasında ve gönderilerde hep oynar; telefonda expo-image ile oynar, telefondan GIF avatar/kapak yükleme düğmeleri eklendi. Doğrudan mesajlarda ve oda sohbetinde GIF yok; GIF arama (Tenor/Giphy) yok. Hiçbiri çalıştırılarak denenmedi.
