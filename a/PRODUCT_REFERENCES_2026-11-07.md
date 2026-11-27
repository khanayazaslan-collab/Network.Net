# NETWORK ürün ve arayüz araştırması — 7 Kasım 2026

## Uygulanabilir örüntüler

**Tek akışa her şeyi yığmamak.** Instagram, kısa videoyu ayrı Reels alanında tutarken aynı içeriğin ana akışta ve Keşfet’te de görünmesine izin veriyor. Hikâyeler ile kalıcı Reels için ayrı paylaşım/ömür beklentileri var. NETWORK’ta Akış, Keşfet, Mesajlar ve Profil girişleri belirgin kalsın; yeni medya türleri geldiğinde ilgili yüzeye ait ayrı blok veya sayfa eklenebilsin. [1]

**Toplulukları tanınabilir ve kontrol edilebilir kılmak.** Threads toplulukları ana menüde bulmayı/değiştirmeyi kolaylaştırıyor, her topluluğa ikon veriyor ve üyeye akışında hangi konuları daha çok ya da az görmek istediğini yönetme imkânı sunuyor. Discord ise özel sunucular, topluluk sunucuları ve herkese açık/keşfedilebilir alanların erişim farklarını görünür tutuyor; hangi kanalların web’de görüneceği üzerinde yönetici ve kullanıcı kontrolleri veriyor. NETWORK davetli kalmaya devam etmeli; web düzenleme aracı gizli alanı veya özel mesajları yanlışlıkla halka açmamalı. [2] [3]

**Keşif tercihlerini kullanıcıya bırakmak.** Pinterest’in Ana Akış tercihleri kullanıcının gördüğü önerileri etkinlik ve ilgi alanlarına göre ayarlamasına izin veriyor. Bu, editör paneliyle kullanıcı deneyimi ayarlarının birbirinden ayrılması gerektiğini gösteriyor: moderatör sitenin tasarımını düzenler; kullanıcı ise kendi akış tercihlerini ve mahremiyetini korur. Reklam alanı yer tutucuları gerçek reklam takibi veya üçüncü taraf reklam kodu değildir. [4]

**Görsel değişiklikleri semantik tasarım tokenlarıyla saklamak.** Material 3 renkleri “arka plan”, “birincil”, “ikincil”, “üzerindeki metin” gibi rollerle eşleştiriyor. Bu yaklaşım, tek tek ekran renklerini rastgele değiştirmek yerine, düzenleyicinin rol tabanlı renk/font/ikon ayarlarını kaydedip uygulamasını destekler. W3C WCAG AA normal metinde en az 4.5:1, büyük metinde 3:1 kontrast ister; renk seçicinin önizleme ve uyarıları bu eşiği korumalıdır. [5] [6]

## NETWORK için tasarım kararı önerisi

Kırmızı-beyaz-lacivert oran talebi %110 ediyor. Ön taslakta bunu 60/30/10 şeklinde normalize ediyorum: beyaz ve çok açık nötrler ana yüzey; kırmızı eylem/öne çıkan durum; lacivert gezinme, başlık ve güven hissi için sınırlı vurgu. Örnek açık palet `#FFFFFF`, `#F7F8FA`, kırmızı `#B42335`, lacivert `#1F3354`, metin `#1E293B`, ikincil metin `#5B6473`. Hesaplanan metin kontrastları beyaz üzerinde sırasıyla kırmızı 6.50:1, lacivert 12.65:1, metin 14.63:1 ve ikincil metin 5.92:1. Koyu temada `#141821` zemin ve `#1E2430` yüzey öneriyorum; `#F27680` kırmızı vurgunun zemindeki kontrastı 6.49:1, açık metin 14.52:1. Bunlar uygulamadan önce kullanıcı onayına sunulacak başlangıç tokenlarıdır.

## İlk düzenleyici sürümünün sınırı

İlk web düzenleyicisi mevcut ana akış ve Keşfet sayfalarında bölüm/blok sırasını değiştirmeyi; bölüm aralarına reklam yer tutucusu, boşluk, görsel bant veya buton eklemeyi; tema renkleri, sınırlı font seçenekleri ve ikon eşleştirmelerini değiştirmeyi hedefler. Masaüstü ve telefon önizlemesi, taslağı önizleme ve yayımlama adımı bulunur. Sürükle bırak yanında klavye ile yukarı/aşağı taşıma seçenekleri de olur. Temel içerik, giriş/gizlilik/güvenlik bileşenleri silinemez. Sayfa düzeni değişiklikleri yalnızca web’de görünür; global tema/font/ikon tercihleri aynı hesabı kullanan web ve Android istemcisinde ortak olabilir.

Düzenleyici yalnızca Docka kurucu hesabıyla web’de açılır. Yetki sunucu tarafında da doğrulanır. Kullanıcı tarafından serbest HTML/JavaScript/CSS çalıştırılmaz; renk, ikon, font, blok türü, görsel kimliği ve bağlantılar izinli listelerle sınırlandırılır. Gerçek reklam ağı entegrasyonu, uygulama mağazasında APK yayımlanması ve normal davetli e-posta kaydı bu tasarım çalışmasının kapsamı dışında ve kendi açık adımlarıdır.

## Kaynaklar

[1]: https://about.instagram.com/blog/tips-and-tricks/how-to-make-instagram-reels "Instagram Reels 2026 resmî ürün rehberi"
[2]: https://about.fb.com/news/2026/06/meta-launching-new-features-500-million-monthly-threads-users/ "Meta Threads topluluk merkezi, özel ikonlar ve akış kontrolleri"
[3]: https://discord.com/blog/making-content-from-discoverable-servers-easier-to-discover "Discord keşfedilebilir sunucu/kanal kontrolleri, 27 Ekim 2026"
[4]: https://help.pinterest.com/en/article/tune-your-home-feed "Pinterest Ana Akış öneri tercihleri"
[5]: https://m3.material.io/styles/color/roles "Material Design 3 semantik renk rolleri"
[6]: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html "W3C WCAG 2.2 kontrast açıklaması"
