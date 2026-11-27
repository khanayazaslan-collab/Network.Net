# NETWORK — Moderatör ve tasarım araçları

## Moderatör ekleme

NETWORK **web sürümüne** Docka ile giriş yapın. Profil'de **Moderatör ekle / Ekip yönetimi** düğmesini açın. **Moderatör ekle** seçeneğinden kullanıcı adı, görünen ad ve güçlü bir ilk parola belirleyin. İzin kutularını ayrı seçin:

| İzin | Yapabilecekleri |
|---|---|
| Tasarımı düzenle | Renk/font/ikon ve sayfa bloklarının taslağını hazırlama |
| Tasarımı yayınla | Taslağı üyelerin görünümüne uygulama ve önceki yayına dönme; düzenleme izni de gerekir |
| İçerik moderasyonu | Bildirilen gönderiyi inceleme, düzenleme, kaldırma; özel mesaj erişimi yok |
| Davetleri yönet | Kapalı ağa tek kullanımlık davet oluşturma |

**Özel rozet ikonu yükle** ile kare PNG, JPEG veya WebP seçin. İkon avatar değil, kullanıcı adına eşlik eden görevli rozeti olarak görünür. En fazla 5 MiB; şeffaf kare PNG iyi sonuç verir. SVG veya çalıştırılabilir dosya kabul edilmez. **Hesabı oluştur** ile kaydedin. Görevliye kullanıcı adını ve ilk parolasını güvenli, özel bir kanaldan iletin; parolayı kod dosyalarına yazmayın. Görevli Ayarlar'dan parolasını değiştirir. Parola kayıt sonrası ekranda saklanmaz/gösterilmez.

Görevli yeni moderator ekleyemez; kurucu veya sınırsız premium olmaz. Docka'nın kaligrafik D'si uygulama sahibine özeldir. Moderator listesindeki **İzinler ve rozet** ile düzenleme; **Devre dışı bırak** ile oturumları kapatma yapılır. Kişinin paylaşımları silinmez. Bu özel görevli hesabının sahibi tarafından kurulması, normal üyelerin e-posta doğrulamasını kaldırmaz.

## Görsel düzenleyici

Profil'de **Görsel düzenleyici**yi açın. Düzenleyici yalnızca web'dedir; görevliler yalnızca kendilerine verilen izinle açar. Sayfa ve konumu seçin. Akış, Keşfet, Profil, Mesajlar üzerinde üst/alt ve uygun geniş ekran yan alanında blok eklenebilir. Reklam alanı yalnızca **yer tutucu**dur; gerçek reklam servisine bağlanmaz. Buton, görsel bant, boşluk ve ayraç seçilebilir; bloklar yukarı/aşağı veya sürükleyerek taşınır. Sabit çekirdek sosyal içerik ve güvenlik akışları serbestçe silinmez.

Tema sekmesinde açık/koyu palet, font seçenekleri, köşe biçimi ve gezinme ikonları düzenlenir. Masaüstü veya telefon önizlemesinden kontrol edin. **Taslağı kaydet** bütün kullanıcıların görünümünü hemen değiştirmez. **Yayınla** site tasarımını uygular. **Önceki yayına dön** son kaydedilmiş aktif görünümü geri getirir. Sayfa blokları yalnızca web'e, ortak renk/font/ikon tercihleri web ve mobil istemciye uygulanır. Yayınlı arayüz config'inin değişmesi, yeni uygulama kodunun platforma yayınlanmasıyla aynı şey değildir.

## Mevcut sınırlar

Genel üyelik gerçek e-posta göndericisi kurulana kadar kapalıdır. Davet bağlantısı tek başına e-posta doğrulamasını atlamaz. Anonim alan gerçek yaş doğrulaması bekler. PWA, ana ekrana kurulabilen web uygulamasıdır; gerçek Android APK değildir. Bu yeni kaynakların canlı siteye yayın durumu teslim mesajında ayrıca belirtilir.

Harici buton adresleri `shared/site-design.ts` içindeki kesin alan adı izin listesiyle sınırlıdır. Varsayılan yalnızca NETWORK alan adıdır. Yeni bir reklam/iş ortağı alan adı sahibi tarafından incelenip kaynak listesine eklenmeli ve kod yayınlanmalıdır; tasarım editörleri rastgele harici alan adlarını yayına sokamaz. Uygulama içi `/`, `/discover`, `/compose`, `/messages`, `/profile`, `/install` adresleri kullanılabilir. Android launcher/splash değişikliği uygulama yeniden derlemesini gerektirir; yayınlı web theme-color ise ortak tema ile güncellenir.
