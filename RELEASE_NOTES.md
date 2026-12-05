# NETWORK Mobil beta — release notları

## 1.1.2 — Kulüp araçları, hesap moderasyonu ve Yılan

- Kulüp oda oluşturma ve etkinlik alanları tek dokunuşla açılıp kapanan panellere alındı.
- Hesap moderasyonu yetkisi eklendi. Yetkili moderatörler ile adminler hesap kartından gerekçeli dondurma/ban işlemi yapabilir; sunucu tarafı izin ve hedef hesap kontrolleri uygulanır.
- Oda arayüzü açık/koyu NETWORK temasını takip eder. Web içeriği genişletildi, mobil yatay kenar boşlukları azaltıldı.
- Yılan oyunu klavye ve mobil yön tuşlarıyla oynanır; yem başına 10 puan verir. Global liderlik tablosu, en iyi skor ve toplam puan API'si eklendi. Kulüpler içinden de açılabilir.
- `drizzle/0011_yilan_and_moderation.sql` hesap işlem türlerini ve oyun puanı tablosunu ekler.
- Uygulama sürümü 1.1.2 olarak işaretlendi; JavaScript OTA uyumluluğu için runtime 1.0.8'de tutuldu.

## 1.1.1 — Açık beta birleşik güncellemesi (hazırlık)

1.1.0–1.1.3 için planlanan açık beta kapsamı bu sürüm numarasında bir araya getiriliyor. Bu sürüm tam sürüm değildir; 1.2.0, kullanıcı açıkça tam sürüme geçiş istediğinde hazırlanacaktır.

- Kulüplere etkinlik oluşturma, tarih/konum/açıklama ekleme ve katılıyorum/ilgileniyorum yanıtları eklendi. Yalnızca kulüp sahibi ve moderatörler etkinlik oluşturabilir; üyeler yalnızca katılım yanıtı verebilir. Etkinlikler kulüp üyelerine özeldir.
- Açık beta için hata, fikir, kullanım deneyimi ve diğer kategorilerinde geri bildirim gönderme ekranı eklendi. Docka’ya özel yönetim ekranı geri bildirimleri inceler, çözüldü/açık durumlarını yönetir; liste ve durum değiştirme API'leri sunucuda owner rolüyle sınırlandırılır.
- Docka’ya özel beta yönetim merkezi eklendi; şikâyet, ekip, davet, Android sürüm bildirimi ve tasarım ekranlarına erişim sağlar.
- Keşfet ilk açıldığında bütün üyeleri listelemiyor; üye araması yapılınca sonuçları gösteriyor. Boş aramada gönderi keşfi devam eder.
- Profil ekranına avatar, kısa biyografi ve ilk takip adımlarını gösteren tamamlanma kontrolü eklendi.
- Site yöneticilerine üye arama ve gerekçeli askıya alma/yeniden etkinleştirme eklendi. Askıya alma mevcut oturumları iptal eder; işlem aktör, hedef, gerekçe ve zamanla denetim kaydında tutulur. Diğer yönetici/kurucu hesaplarına müdahale yalnızca Docka’ya açık.
- Kulüp etkinliği oluşturulduğunda kulüp üyelerine uygulama içi etkinlik bildirimi kaydedilir.
- Sesli/görüntülü oda istemcileri, ICE bağlantısı kalıcı olarak `failed` olduğunda bozuk eş bağlantısını temizleyip oda eşitlemesinin yeni teklif üretmesine izin verir. Geçici `disconnected` durumunda otomatik toparlanma için bağlantıyı hemen kapatmaz.
- Kesişim akışlarına üye yanıtlı anketler ve tarihli buluşma planları eklendi; akış üyeliği sunucuda doğrulanır, her üyenin tek yanıtı güncellenir.
- Bildirim türü, tür bazlı ses ve saat aralıklı sessiz zaman tercihi eklendi. Ayarlar her cihazın push kaydına eşlenir; sunucu push gönderiminde tür ve sessiz saat filtresi uygular.
- Docka yönetim merkezine API/veritabanı durumu, aktif hesap, gönderi, kulüp, açık şikâyet ve bekleyen geri bildirim sayacı eklendi.
- Kulüp etkinlikleri, beta geri bildirimleri ve gerekçeli hesap işlemleri için `drizzle/0010_open_beta_111.sql` ileri veritabanı migration'ı eklendi.
- Web ve mobil uygulama sürümü 1.1.1 olarak işaretlendi. Runtime 1.0.8'de tutuldu; değişiklikler JavaScript/web ve backend kapsamındadır. Android versionCode sonraki native paketin güncelleme olarak tanınması için 7'ye yükseltildi.

Bu kaynak hazırlığı henüz canlıya gönderilmedi. Veritabanına 0010 migration'ı uygulanmadan yeni etkinlik ve geri bildirim uçları çalışmaz. Canlı web sunucusu/OTA yayını, APK üretimi ve cihazlarda uçtan uca kabul kontrolü yapılmadı. Görüntülü/sesli aramaların ağ koşullarında kusursuzluğu garanti edilmiş sayılmaz; bu sürüm için gerçek cihaz testleri ayrıca gereklidir.

Bu, 1.1.0–1.1.3 yol haritasının tamamlandığı anlamına gelmez. Kesişim akışlarında anket/etkinlik planlama, bildirim türü başına ayrı ses ve sessiz saat tercihleri, Docka panelinde canlı sistem ölçümleri ve çağrıların gerçek cihaz/ağ koşullarında kabul kontrolü bu kaynak hazırlığında henüz tamamlanmadı. Bu maddeler bitmeden 1.1.1'i tamamlanmış sürüm olarak işaretlemeyin.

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

Profil fotoğrafı 50 MB, GIF avatarı ve kapak 100 MB; hareketli profil görsellerini yönetici, moderatör ve premium hesaplar kullanabilir. Normal üyelerin GIF yüklemesi sunucuda da reddedilir. Paylaşımlarda herkes 5 MB'a kadar GIF/animasyonlu WebP paylaşabilir; videolar 25 MB ile sınırlıdır.

## Web ve mobil geliştirme ayrımı

Web/API Docker Compose ile 3000 portunda, mobil Expo/Metro 8081 portunda çalışır. `mobile_windows.cmd` Expo Go için QR gösterir; native geliştirmede API adresi Metro host bilgisinden çözülür. Web ve Android/iOS için ayrı npm betikleri ve Windows mobil başlatıcısı eklendi. Bu proje klasöründe native APK üretilmedi; `eas.json` preview profili EAS APK derlemesine hazırdır.

## 1.0.6 source preparation — 2026-11-30

This source update adds room owner controls, clubs and text channels, post comments, an in-app notification center and push-token registration, call invitation messages, a Turnstile verification scaffold, and native camera/microphone/notification permissions. See `SURUM_1.0.6_KURULUM.md` for keys, migration, and release steps.

This source change is not a live web deployment or an Android APK. Turnstile keys are pending; FCM/APNs credentials are not ready; native voice/video calling is not implemented (the current room client is web-only). VFX and custom event sounds are incomplete. Native permission/module changes cannot be added to an existing APK through OTA.

## 1.0.6 completion update — native calling and event effects

The mobile room screen now uses `react-native-webrtc` with mic/camera controls, room membership checks, and the existing room signaling API. The Expo config now includes its native plugin, and a custom Android/iOS build is required; Expo Go and OTA cannot load this native module. Expo's SDK 57 WebRTC example uses React Native WebRTC 124.0.6 and the corresponding config plugin; this project pins 124.0.7 with plugin 12.0.0. The prebuild configuration resolves locally, but no EAS/APK build or physical-device call was performed.

Short original sound effects and animated/haptic event feedback now cover likes, comments, notifications, calls, and room entry/exit. The existing “Bildirim sesleri” switch enables/disables sound; haptic feedback is used on native devices.

For better connectivity across restrictive NATs, the room API issues authenticated, ten-minute Coturn REST credentials when `NETWORK_TURN_URLS` and `NETWORK_TURN_SHARED_SECRET` are set. Without a Coturn service/secret the app falls back to public STUN and some networks may not connect. FCM/APNs credentials and Turnstile keys are still external setup items; push delivery and CAPTCHA verification are not live until configured.

## Android otomatik OTA davranışı — 1 Aralık 2026

1.0.6 APK artık EAS production update kanalını kullanır. Uygulama açılış/ön plana geliş/15 dakikalık açık oturum kontrolünde uyumlu JavaScript ve asset güncellemelerini otomatik indirip uygulamayı yeniden başlatır; kullanıcıdan APK indirmesi gerekmez. Native modül veya izin değişikliğinde yine yeni APK gerekir. Doğrudan APK kurulumu Android sistem onayı ister. Uygulama kapalıyken OS push güncelleme bildirimi FCM credentials gerektirir ve FCM henüz kurulmadı.

## 1.0.7 — topluluk deneyimi kaynak güncellemesi

- Ortak akışlar: üyeler konu başlıklarına göre akış kurup davetleri kabul edebilir; ortak akışta yalnızca herkese açık gönderiler gösterilir.
- Akış kontrolü: önerilen/sıralı görünüm ve geçici olarak daha çok/daha az görmek istediğin konu tercihleri.
- Kulüplerde haftalık soru açma ve yanıtları görüntüleme.
- Kulüp ve birebir konuşmalar için ortak “Sonra Bak” panosu; https bağlantısı, not ve sohbet mesajını panoya ekleme.
- Canlı ses odalarında katılımcılarla paylaşılan ve oda kapandıktan sonra da erişilebilen özet notları.
- Mobilde oda listesi ve native WebRTC oda/arama akışına erişim; odalar sekmesi görünür.
- Sürüm bilgisi 1.0.7, Android versionCode 3. Native WebRTC zaten yüklü 1.0.6 runtime ile uyumlu tutularak OTA uyumluluğu korunuyor.

### 1.0.7 dağıtım gereksinimleri

Bu kaynak değişikliği henüz canlı web dağıtımı veya APK değildir. Önce veritabanını yedekleyip `drizzle/0008_community_experience.sql` migration'ını uygulayın; sonra API/web uygulamasını yeni kaynakla build edip dağıtın. Migration yapılmadan yeni community API uçları çalışmaz. Migration / canlı altyapı bu çalışma alanından doğrulanmadı.

Android'de 1.0.6 runtime kullanan mevcut APK, native konfigürasyonu eşleşiyorsa EAS `production` OTA yayınını alabilir. Bu sürüm native davranışları değiştirir; mevcut binary'nin `react-native-webrtc` ve bildirim yapılandırmasını içerdiğini gerçek cihazda doğrulamadan OTA uyumlu olduğunu varsaymayın. Yeni APK gerekiyorsa `versionCode` artırılmalı ve EAS Android imzalama credentials kullanılmalıdır. Kaynakta OTA yayınlanmadı ve APK üretilmedi.

Uygulama açıkken güncelleme kontrolü açılışta, ön plana dönüşte, 15 dakikada bir ve Android bildirimine dokununca çalışır. Arka planda/kapatılmış uygulamaya OS push göndermek için EAS'e Firebase FCM v1 service account credentials eklenmesi gerekir; FCM henüz hazır değil. Push olmadan uygulama sunucuya bağlandığı ilk uygun zamanda güncellemeyi kontrol eder. Android güvenlik modeli, normal uygulamanın kullanıcı onayı olmadan APK'yı sessizce kurmasına izin vermez.

0007 ve 0008 migration'ları, web/API imajı ve Android OTA 1 Aralık 2026'da yayımlandı. Yeni APK üretilmedi; mevcut 1.0.6 runtime hedeflendi. Gerçek Android cihaz/çağrı doğrulaması yapılmadı.

## 1.0.7 gezinme güncellemesi

- Kulüpler, Kesişim akışları, odalar ve diğer bölümler web masaüstü menüsüne eklendi. Kulüplerin önce görünür bir menü girdisi olmayıp yalnızca Odalar ekranındaki bağlantıdan açılabilmesi giderildi.
- Masaüstü web menüsü artık oturum açılmış tüm uygulama rotalarında sabit kalır.
- Mobil alt menü Ana sayfa, Keşfet ve Profil ile sadeleştirildi. Diğer bölümler sol üst menüden veya ekranın sol kenarından kaydırarak açılan panelden erişilir.
- Oyunlar için “Yakında” ekranı eklendi; Premium, Ayarlar, Mesajlar, Bildirimler ve Paylaş menüde yer alır.
- Sekme, düğme ve menülerde hafif basma/odak animasyonları eklendi.

## 1.0.9 — Kulüpler ve kanal odaları

- Kulüpler isteğe bağlı parola ile kurulabilir; parola veritabanında güçlü scrypt özeti olarak saklanır. Kilitli kulüpler, doğru parola girilmeden kanal ve üye listesini açmaz.
- Kulüp sahibi parolayı değiştirebilir veya kaldırabilir; site yöneticisi tüm kulüpleri yönetip kapatabilir.
- Masaüstü webde sağ tarafta üye listesi ve kurucu/moderatör/üye rolleri görünür. Mobilde liste kulüp içeriği altında yer alır.
- Kulüp kanalları yazı, ses ve görüntülü oda türlerini destekler. Görüntülü odalar mevcut premium erişim kuralına tabidir.
- Kulüp oyun odaları için “Yakında” durumu gösterilir; oyunlar etkinleştiğinde kulüplere de eklenecek.
- Mevcut 1.0.8 Android runtime korunarak 1.0.9 JavaScript OTA dağıtımı desteklenir; yeni APK gerekmez.
