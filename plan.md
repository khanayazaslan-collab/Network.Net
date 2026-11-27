# NETWORK Mobil — onaylı uygulama planı

## Kullanıcı kararı ve hedef

Kullanıcı Android telefonundan yazıyor ve **A — bağımsız mobil kullanım** planını onayladı. Hedef, Android telefona indirip kurabileceği gerçek APK'dır. Uygulama farklı Wi-Fi ve mobil veriden erişilebilir bir backend'e bağlanır; PC'nin açık olmasına bağlı olmayacaktır. Önceki PC/localhost Flask hesabı, gönderi veya SQLite verisinin yeni managed backend'e otomatik taşınacağı varsayılmayacak; uygulama ve backend yeni bir beta kurulumuyla başlayacaktır. Önceki yerel site ve indirilen ZIP ayrı teslimdir.

## Ürün kapsamı

Önceki kapalı NETWORK web MVP'sinde çalışan ürün davranışlarını mobilde sun: yönetici tarafından üretilen tek kullanımlık davetle kayıt; e-posta onayı; giriş/çıkış ve kişisel parola yenileme; davetli ana akış; metin/fotoğraf paylaşımı ve görünürlük; beğeni, paylaşım silme; üye arama/keşfet/takip; profil, biyografi, avatar ve kapak; tema, profil/mesaj gizliliği; engelleme/bildirim; bire bir metin sohbeti.

Gerçek e-posta gönderimi ve ilk yönetici onboarding'i yapılabilir olmalı. SMTP veya sağlayıcı sırrı bu oturumda yoksa SMTP'yi bağlamak için kullanıcıdan güvenli panel üzerinden sağlayıcı yapılandırması istenir; doğrulama linki mobil istemciye/halka açık ekrana düşürülmez. İlk yönetici için güvenli, tek kullanımlık kurulum yöntemi gerekir; ilk web kullanıcısının otomatik admin yapılması kabul edilmez. Mevcut yerel DB/veri aktarımı ayrıca talep edilmediğinden kapsam dışıdır.

Anonim alan, mobil uygulamada dahi gerçek ve güvenli yaş doğrulaması kurulana kadar kilitli kalır. Yüz taraması, AI yaş tahmini, yaş kanıtı/itiraz yolu ve `age_verified` açma davranışı hazırmış gibi gösterilmez. Abonelik/ödeme/öne çıkarma, sesli/görüntülü/ekran paylaşımlı odalar, canlı yayın, oyun eşleştirme ve uçtan uca şifreleme sonraki aşamadır; çalışır özellik gibi görünmez.

## Mimari ve gerçek erişim

Sabit managed Mobile starter: Expo Router / React Native / TypeScript / NativeWind; sabit Metro `8081` ve API `3000`. `app/` mobil akışları, `components/` ortak arayüzü, `lib/` auth/API/tema/bağlantı adaptörlerini, `server/` Express/tRPC API'sini, `drizzle/` managed MySQL şemasını taşır. Native mobil istemci yayımlanan kalıcı HTTPS adresini Expo config içinden alır; web Preview relative API kullanır. Üretimde sürüm içine localhost/preview adresi gömülmez. Kalıcı kullanıcı, gönderi, takip, davet ve mesaj verileri yalnızca uygulama backend/veritabanında tutulur. Web preview ve Expo Go bir Android APK ile aynı şey değildir.

Kayıt ve oturum, kullanıcının önceki e-posta/parola+davetli ürün davranışını korur; Manus OAuth ile sessizce değiştirilmez. API oturumları sunucu tarafından doğrulanır; parolalar güçlü Argon2id veya proje uyumlu eşdeğer yavaş hash ile işlenir. Ücretli veya hassas kullanıcı özellikleri kapsam dışı kalır.

## Tasarım

Daha önce onaylanan sıcak, insan odaklı NETWORK editoryal/Stripe Press yönünü mobilde devam ettir. Sıcak kağıt/açık zemin, okunaklı serif-display + sans body hiyerarşisi, koyu modda aynı kontrast/ritim, tek elle erişilebilir alt navigasyon ve en az 44px dokunma hedefleri kullan. Yerel web projesindeki mevcut marka tokenları ve demo görselleri kullanılabiliyorsa yeniden kullan; örnek fotoğrafları demo olarak etiketle. Launcher ikonu için kare, köşeleri görsele gömülmemiş özgün NETWORK işareti üret; native adaptive icon dosyalarını ve `app.config.ts` referanslarını güncelle, uygulama/bundle ID'lerini değiştirme. Hareket yalnızca kısa ekran ve etkileşim geri bildirimidir. Türkçe metinler dürüst ve sade; uygulanmamış özellikleri 'sonraki aşama' olarak açıkça ayır.

## APK teslimi ve yayın sınırı

Expo/Android native APK, kabul edilmiş proje kaynaklarından proje panelindeki gerçek Android build akışıyla alınır; sandbox içinden APK release build çalıştırılmaz. Expo hesabı/yetkilendirmesi gerekirse kullanıcı bunu panelde korumalı bağlama akışıyla tamamlar; token sohbet veya koda girilmez. APK'nın binary çıktısı doğrulanmadan APK hazır denmez.

Bağımsız kullanım için API'nin genel ağdan erişilebilir olması gerekir; davetli kimlik doğrulama kayıtları kapatır ama API'nin kendisini gizlemez. Kullanıcı yayını açıkça onayladı; backend `https://networkapp-mxwz3qgp.manus.space` altında yayınlanmıştır. Bu projede ayrıca özel alan adı seçilmemiştir. SMTP sağlayıcısı yoktur ve kullanıcı istemediğinden e-posta onayını atlayan bir normal üyelik yolu oluşturulmamıştır.

## Son karar — SMTP henüz yok

Kullanıcı e-posta gönderim ayarının bulunmadığını belirtti. Bu nedenle sır formu yeniden açılmayacak; kayıt, ilk yönetici kurulumu ve gerçek e-posta onayı sağlayıcı yapılandırılana kadar sunucu tarafında kapalı kalacaktır. Kullanıcı bu durum için sahte doğrulamaya veya e-posta onayını kaldırmaya izin vermedi. Mobil kaynak, arayüz ve APK derleme hazırlığı bağımsız olarak ilerleyebilir; gerçek kullanıcı onboarding'i tamamlanmış sayılmaz.

## Hesap sahibi profili — Docka

Kullanıcı sahibi `Docka` adıyla uygulamada giriş yapan ayrı bir hesap istemiştir: admin ve içerik düzenleyici yetkisi, süre sınırı olmayan kurucu premium hakkı ve kullanıcı adının yanında özgün kaligrafik `𝓓` işareti. Parola korumalı formdan alınmıştır; kaynak koduna, APK'ya, migration seed'e, loga veya yanıta asla yazılmaz; sunucu tarafında hash edilerek saklanır. Önceki kısa parola kullanılmaz. Bu özel ve sahibi tarafından bootstrapped hesap için e-posta adresi/verifikasyonu gerekmez; diğer bütün hesaplar için davet ve e-posta onayı kuralları değişmez. İlk ziyaretçiye otomatik admin verilmez. `𝓓` işareti uygulama sahibi/kurucu olarak etiketlenir; harici servislerin gerçek doğrulanmış hesap rozeti gibi sunulmaz. Sınırsız premium sahip entitlement'ı kalıcıdır; premium özellikler henüz geliştirilmemişse arayüz bunu açıkça belirtir.

## Yayın tamamlandı — 6 Kasım 2026

Kullanıcı backend yayını ve APK aşamasını açıkça onayladı. API kaynak sürümü b0ec7aa02d825b97aa5a481af5da19d26397f441 başarıyla https://networkapp-mxwz3qgp.manus.space adresine yayımlandı. Sağlık ve durum uçları HTTP 200, girişsiz /me HTTP 401 verdi. Docka gerçek internet backend girişinde ve yetkili /me isteğinde doğrulandı; doğrulama oturumu kapatıldı. Native Expo config kalıcı URL’ye bağlandı. `app.config.ts` native sürüm için aynı sabit adresi kullanır. Kullanıcı panelde APK build bölümünü göremeyince hemen test için installable PWA istedi. Version 849dec2cbed6b5ef411451bd9941082eb3b3b615 başarıyla yayımlandı; aynı domain web ekranını ve API’yi sunuyor. Gerçek APK henüz üretilmedi. SMTP yok ve normal kayıt kapalı kalıyor.


## APK paneli görünmediği için hemen test yolu

Kullanıcı Android Manus panelinde Android build bölümü göremediğini ve ek hesap/şart olmadan hemen kurup test etmek istediğini bildirdi. Android release APK platform Dashboard akışına bağlı kalıyor ve sandbox'ta üretilemez. Çözüm olarak Expo web frontend aynı üretim sunucusunun kökünde PWA olarak yayımlandı; manifest, ana ekran simgesi ve servis çalışanı ile HTTPS üzerinden Chrome’a kurulabilir. Bu native APK değildir; kullanıcıya bunun farkı net anlatılır. Service worker API veya özel kullanıcı verisini Cache Storage'a almaz.

## 6 Kasım 2026 — Docka giriş/ana ekran iyileştirmesi

Kullanıcı Docka'ya giriş yapamadığını ve uygulamayı Android ana ekranında görmek istediğini yeniden belirtti. Güvenli kartta yeni sahibi parolası seçildi; yalnızca mevcut Docka hesabının hash'i güncellendi, eski Docka oturumları ve eski reset tokenları kapatıldı. Kimlik, rol, gönderiler ve premium entitlement korunur; sonraki yeniden başlatma parolayı otomatik eski sırla değiştirmez. 09:57 kontrolünde eski domain platform seviyesinde 404, reserved metadata not_found verdi; uygulama kodu/yerel API sağlıklı olduğundan yayın geri getirilip yeni parolayla gerçek browser formundan kontrol edilecek.

Mevcut editoryal tasarımı kullanan `/install` ekranı: web tarayıcı gerçek `beforeinstallprompt` sağlarsa Ana ekrana yükle düğmesi yalnızca kullanıcının tıklamasıyla native web-app install prompt'u açar. Olay yoksa Android Chrome menüsü ve uygulama içi tarayıcıdan çıkma için sade yönerge gösterir; kurulmuş gibi sahte durum vermez. PWA/APK ayrımı açıkça görünür. Native uygulamada bu web kurulumu istenmez. Özel veri/offline cache eklenmez. Oturum açma sayfasından kurulum ekranına erişilebilir.

## Sonraki aşama — web Moderatör / Görsel Düzenleyici (8 Kasım 2026 onaylandı)

### İstek ve korunacak kapsam

Kullanıcı, yalnızca web sürümünde kullanılabilen ve uygulama sahibinin tema, font, ikon, renk, görsel ve bölüm yerleşimini kod yazmadan değiştirebildiği bir moderatör/site düzenleyicisi istiyor. Akış, keşfet, profil ve mesajlar mevcut kapalı NETWORK ürünü olarak kalır. Davetli üyeler web/PWA veya ileride APK ile aynı hesap ve backend üzerinden paylaşım yapar, takip eder ve bire bir sohbet eder. Anonim alan, oda/canlı yayın/oyun, abonelik ve gerçek reklam servisi bu web-builder kapsamına eklenmez; tamamlanmamış özellikler çalışıyormuş gibi sunulmaz.

- **Preserve:** `Docka` kurucu yetkisi, davetli ağ, kimlik doğrulama, e-posta onayı, API ve özel profil/gönderi/mesaj erişim kuralları; mevcut ana gezinme ve sayfa içerikleri; telefondaki PWA/APK kaynak yolu.
- **Improve:** profesyonel kırmızı-beyaz-lacivert görsel sistem; web-only Docka tasarım paneli; ölçülü responsive önizleme; arayüz ayarlarını tek yerden kaydetme/yayınlama.
- **Remove:** mevcut sıcak bej/teal paletteki eski web görünümü; desteklenmeyen içerik türü/ad sağlayıcısı veya serbest kod çalıştırma iddiası.
- **Protected contracts:** giriş, kayıt/davet, e-posta doğrulaması, profil/mahremiyet, paylaşım görünürlüğü, sohbet yetkisi, owner API rolü, PWA `/install`, native app ID ve mobil kullanıcı akışları.
- **Mode:** ana ürün için redesign-preserve; moderatör görsel editörü yeni bir web-only extension.

### Teknik yaklaşım ve proje yapısı

- `app/admin/design.web.tsx` web düzenleyici rotası; `app/admin/design.tsx` native fallback/redirect. Ekran, yalnızca web'de Docka hesabına gösterilir. Hem arayüzde hem backend mutasyon API'sinde owner yetkisi kontrol edilir.
- `components/network/` ortak tema/ikon/blok önizleme parçaları; `lib/network-theme.tsx` açık/koyu tema tercihlerini semantik tokenlarla tutar; kişisel açık/koyu tercihi korunur.
- `server/network/` içinde yayımlanmış/draft site görünümünü sunan API ve allowlist doğrulaması; `drizzle/schema.ts` ile tekil, sürümlü web config kaydı. Üyelere yalnızca aktif yayınlı ayarlar döner; draft sahibi editörle sınırlıdır.
- `app/(tabs)/` mevcut Akış, Keşfet, Paylaş, Mesajlar ve Profil yüzeyleri olarak kalır. Web blok yerleşimleri sadece web görünümünü etkiler; renk/font/ikon tokenlarının web ve native'de ortak uygulanması önerilir. PWA aynı backend ve kullanıcı hesaplarını kullanır.
- Düzenleyici paneli: solda sayfa/blok kitaplığı, ortada web sayfası/360px telefon önizlemesi, sağda seçili öğenin özellikleri. Bloklar arasında yeni reklam yer tutucusu, buton, görsel bant, ayraç ve boşluk eklenir; öğeler sürükle bırak veya klavye ile yukarı/aşağı taşınır. Güvenlik/kritik auth ve içerik bileşenleri silinemez. Renk, font, ikon ve URL seçimleri allowlist ile doğrulanır; kullanıcı HTML/CSS/JS'i sunucuda çalıştırılmaz. Reklam kutusu yalnızca boş yer tutucudur.
- Editörde **Taslağı kaydet → önizle → yayına al → son yayınlanan görünüme geri dön** iş akışı önerilir. Yayınlı config server tarafından tek işlemde etkinleşir; geçersiz ayar tüm kullanıcılara uygulanmaz. Geri alma için son başarılı yayın sürümü tutulur.
- `app/admin/invites.tsx` ve `app/admin/reports.tsx` gibi mevcut owner alanları ve paylaşılan `drizzle/`/`tests/` yapısı korunur; yeni tablo/API için migration ve owner-only regression testleri eklenir.

### Design Read ve dials

- **Artifact:** Davetli sosyal ağın duyarlı web arayüzü ve web-only görsel site editörü.
- **Audience:** davetli genel kitle; tasarım editörü için yalnızca Docka kurucu hesabı.
- **Visual language:** profesyonel, editoryal kırmızı-beyaz-lacivert; tanıdık sosyal akış ve panelde net yaratıcı kontroller.
- **Constraints:** kullanıcı aynı hesabı web ve Android'de kullanır; düzenleyici yalnızca web'de; kapalı ağ/mahremiyet kuralları bozulamaz; 360px telefon önizlemesi ve geniş masaüstü gerekir.
- **Visual variance 5/10:** ana akış ve gezinme tanıdık kalır; düzenleyici farklı, belirgin bir üç kolonlu stüdyo düzenine sahiptir.
- **Motion 3/10:** sadece seçim, sürükleme, kaydetme ve önizleme geri bildirimi; reduced-motion tercihinde hareket kapalı.
- **Information density 6/10:** sosyal sayfada dengeli; editörde yoğun kontroller gruplandırılır.
- **Asset dependence 3/10:** mevcut NETWORK işareti ve mevcut medya upload kullanılır; yeni logo icat edilmez.
- **Brand fidelity 6/10:** NETWORK adını/işaretini koru; kullanıcı tarafından açıkça istenen yeni palette geç.

### Görsel sistem taslağı

- Kullanıcının yazdığı `%60 beyaz + %40 kırmızı + %10 lacivert` toplamı `%110` ediyor. Kullanıcının açık tabanı ve renk sırasını koruyup, uygulanabilir ilk yorum olarak **%60 beyaz/açık nötr, %30 kırmızı vurgulu yüzey/eylem, %10 lacivert yapısal vurgu** önereceğim; bu oranlar piksel ölçümü değil görsel ağırlık rehberidir.
- **Açık:** zemin `#FFFFFF`, ikincil yüzey `#F7F8FA`, metin `#1E293B`, kırmızı birincil `#B42335`, lacivert `#1F3354`, ikincil metin `#5B6473`. Örnek kontrast: beyaz üzerinde kırmızı 6.50:1, lacivert 12.65:1, metin 14.63:1, ikincil metin 5.92:1.
- **Koyu:** zemin `#141821`, yüzey `#1E2430`, metin `#F6F7FA`, ikincil metin `#BAC2CF`, kırmızı vurgu `#F27680`; kırmızı zeminde 6.49:1, metin 14.52:1 kontrast.
- **Color philosophy:** beyaz okuma alanı; kırmızı eylem ve dikkat; lacivert güven veren iskelet ve seçili durum. Zeminleri kırmızı bloklarla doldurma; aksiyon rengini anlam ve kontrast eşleşmeleriyle uygula.
- **Layout paradigm:** Akış/Keşfet mevcut içerik sütununda kalır. Editör sayfayı görsel olarak ortada, blok kitaplığını sol yanda ve bağlam özelliklerini sağ yanda düzenler; mobil önizleme bir anahtarla açılır.
- **Signature elements:** kırmızı seçili blok çerçevesi ve ekleme çizgisi; lacivert gezinme/aktif ikon; küçük, düz ve kontrastlı token etiketleri.
- **Interaction:** kaydetme ve yayınlama ayrı; her blok ekleme/taşıma preview'a anında yansır; klavye ile reorder ve açık undo/revert; kullanıcıya yanlışlıkla tüm üyelerin tasarımını değiştirdiği belirsiz bir “otomatik kayıt” yapılmaz.
- **Animation:** 150–200ms ease-out; drag ghost/selection only; reduced-motion respects OS.
- **Typography:** mevcut sistem sans varsayılanı korunur; editörden güvenli biçimde seçilebilir sistem-sans, Georgia/serif ve desteklenen yerel font yığınları. Serbest harici font URL'si yüklenmez.
- **Brand essence:** “Davetle girilen, paylaşım ve topluluk için daha fazla kontrol sunan sosyal alan”; kişilik: profesyonel, sıcak, güvenilir.
- **Brand voice:** kısa, açık, kullanıcı kontrolünü belirten metinler. Örnek: “Kimlerin göreceğini seç.” / “Önizle, sonra yayına al.”
- **Wordmark & logo:** mevcut NETWORK simgesi ve adı korunur; yeni ayrı marka işareti çizilmez.
- **Signature brand color:** erişilebilir koyu kırmızı `#B42335`.

### Yayın/üyelik bağımlılıkları ve fallback

Yayımlanmış beta adresi `https://networkapp-mxwz3qgp.manus.space` mevcut PWA/yayın ortamıdır; şu anki PWA APK değildir. Gerçek Android APK ancak native build aracıyla üretildiğinde teslim edilir. SMTP henüz yapılandırılmadığı için sıradan davetli hesapların e-posta ile kayıt/onay adımı tamamlanamaz; mevcut güvenlik kararı gereği e-posta doğrulaması gizlice atlanmayacaktır. Davetlilerin gerçek kaydı için SMTP kurulumu veya kullanıcı tarafından ayrıca onaylanmış başka bir davet doğrulama akışı gerekir.

Planın ilk yazımında WebDev çalışma alanı recovery aşamasındaydı. 8 Kasım'da araçlar erişilebilir oldu ve kullanıcı planı/onboarding'i onayladı. TODO sonuçları güncellendi; kaynak geliştirme ve doğrulama yürütülüyor. Yeni canlı kod yayını veya gerçek APK tamamlanmış değildir.

Bu araştırmanın kaynak özeti: [PRODUCT_REFERENCES_2026-11-07.md](PRODUCT_REFERENCES_2026-11-07.md).

## 8 Kasım 2026 — onay ve moderatör yönetimi

Kullanıcı web düzenleyici planını ve Serena onboarding'i onayladı. WebDev araçları yeniden erişilebilir. `Moderatör ekle` yalnızca Docka sahibinin açabildiği web yönetiminde bulunacak. Sahip kullanıcı adı, görünen ad, güçlü ilk parola, seçilebilir izinler ve özel PNG/JPEG/WebP rozet görseli ile yeni görevli hesabı oluşturabilir; izinleri daha sonra değiştirip hesabı devre dışı bırakabilir. Yeni moderatör kurucu/owner olmaz, Docka'nın kaligrafik D rozetini veya sınırsız premium hakkını otomatik kazanmaz. Kurucu yönetimi devredilemez. Moderatör özel görevli hesabı sahibi tarafından doğrudan kurulduğu için e-posta göndericisi olmadan kullanıcı adıyla oturum açabilir; bu istisna normal davetli kayıt/e-posta onayını değiştirmez.

İzin seçenekleri: tasarım taslağı düzenleme, tasarım yayınlama/geri alma, içerik moderasyonu ve davet yönetimi. Yayınlama izni taslak düzenleme iznini de gerektirir; yeni moderator oluşturma/rol yükseltme yalnızca Docka'ya aittir. İzinler sadece client tarafında değil her API isteğinde güncel DB üzerinden denetlenir. Görevli rozetinin metni/ikonu görüntü amaçlıdır; izin veren unsur rozet değildir. Dosyalar sunucuda yeniden kodlanır; SVG/HTML/script kabul edilmez. Kullanıcıların özel mesajları moderator paneline verilmez. Hesap oluşturma parolaları loga/Git'e yazılmaz; server hash'ler. Bu turda gerçek kişiye ait moderator hesabı örnek veri olarak yaratılmayacak; araç kullanıcı tarafından kullanılacak.

### Kaynak teslimi ve onboarding durumu

Kullanıcı Visual Studio kaynaklarını da istedi. Tam TypeScript kaynak projesi, migration/testler, `.vscode/tasks.json`, Türkçe Visual Studio/VS Code kurulum rehberi ve paylaşılabilir Serena bellekleri temiz bir ZIP olarak teslim edilecek. Paket hazır .NET solution veya APK diye sunulmayacak; `.env`, DSN, parolalar, native imza anahtarları, oturum verileri ve `node_modules` bulunmayacak. Windows Node.js/PNPM kurulumu gerektirir. Onboarding `core`, `tech_stack`, `suggested_commands`, `conventions`, `task_completion`, `frontend/core`, `backend/core` belleğine yazıldı; isteğe bağlı `serena memories check` kökte referansları doğrular.

## 8 Kasım kaynak teslimi durumu

Yeni web moderator/düzenleyici kaynakları, renk/font/ikonları ve web/native ayrımı uygulanıp 72 test+TypeScript+tam build ile kontrol edildi. Additive migration uygulanmış, test moderator kullanıcıları gerçek DB’de oluşturulmamıştır. Read-only inceleme sonrası Keşfet görevli görünürlüğü, paylaşılmış tasarım medya ömrü, harici alan allowlist ve PWA tema metadata’sı düzeltilmiştir. Kaynak ZIP Visual Studio Open Folder/VS Code içindir; sırlar hariçtir. Yeni kodun canlı yayını bu istekte açıkça istenmediğinden ayrı onay bekler; otomatik yayın kapalıdır.
