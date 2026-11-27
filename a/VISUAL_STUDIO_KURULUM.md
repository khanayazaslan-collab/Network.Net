# NETWORK kaynak kodları — Windows'ta açma

Bu paket gerçek NETWORK web/PWA ve Expo mobil **TypeScript** kaynak projesidir. C#/.NET uygulaması veya hazır Android APK değildir. VS Code en kolay seçenektir; Visual Studio'da da **Dosya → Aç → Klasör** ile incelenebilir. C# solution dosyası gerekmez.

## Başlangıç

ZIP'i `C:\Users\yusuf\Desktop\ayaz\NETWORK` gibi bir klasöre çıkarın. Node.js 22 LTS kurun. Visual Studio'da Node.js geliştirme iş yükünü seçin veya VS Code'da klasörü açın. Terminalde proje klasöründe:

```powershell
corepack enable
corepack prepare pnpm@9.12.0 --activate
pnpm install --frozen-lockfile
pnpm dev
```

Web geliştirme ekranı `http://localhost:8081`, API `http://localhost:3000/api/health` üzerindedir. Terminal kapanırsa servisler de kapanır. `CI` ortam değişkeni varsa geliştirme sırasında kaldırın; Expo yenilemesini durdurur. Kaynak paket `.env`, gerçek veritabanı adresi, parolalar veya depolama/e-posta sırlarını içermez. Bunlar olmadan yerel API hesap/veri/medya işlevlerinin tamamını çalıştırmaz; bu kasıtlı güvenlik sınırıdır. Görsel ve kodları incelemek için yerel web ekranı kullanılabilir. Canlı hesapları denemek için yayımlanmış NETWORK adresini kullanın; yerel değişiklikler canlı siteyi otomatik değiştirmez.

VS Code `.vscode/tasks.json` dosyasında geliştirme, TypeScript kontrolü, test ve web/arka uç build görevleri vardır. Visual Studio için `Open Folder` ve terminal komutları yeterlidir. Kaynak `app/`, `components/`, `lib/`, `shared/`, `server/`, `drizzle/`, `tests/` klasörlerindedir.

## Kontrol ve derleme

```powershell
pnpm check
pnpm test
pnpm build
```

Son komut Node API ve Expo Web/PWA çıktısını oluşturur; Android APK üretmez. APK, yönetilen mobil projenin gerçek native derleme adımında alınır. Testler gerçek üretim kullanıcılarını yaratmamalı/silmemeli. `pnpm db:push` yeni tablo migration'ını uygular; veri tabanı geliştirme ve üretimde ortak olabilir. SQL'i incelemeden veya doğru veritabanını seçmeden çalıştırmayın.

## Yeni yönetim alanları

Web'de Docka ile girişten sonra **Profil → Moderatör ekle / Ekip yönetimi** ile hesap kurulur; **Görsel düzenleyici** ile tasarım taslağı hazırlanır. İzinler ayrı seçilir. Moderator sahibi olmaz, premium otomatik verilmez; rozet sadece görseldir. Parolaları kaynağa veya sohbete yazmayın. Yeni görevlinin ilk parolasını kendisine güvenli bir yolla iletin; kendi Ayarlar ekranından değiştirebilir.

## Bağlam belleği

`plan.md`, `TODO.md` ve `.serena/memories/` proje kararlarını ve kod haritasını tutar. Serena CLI kuruluysa proje kökünde `serena memories check` referansları denetler. Bu araç uygulamanın çalışması için gerekli değildir.

`run_windows.cmd`, Node.js/Corepack kuruluysa doğru kilitli PNPM sürümünü kullanarak bağımlılıkları kurup geliştirme ekranını açar. Sunucu sırları olmadığı için yerel hesap/veri işlevlerinin eksik olması normaldir. Harici buton bağlantıları `shared/site-design.ts` izinli alan listesiyle sınırlıdır; yeni alan sahibi tarafından incelenip bu kaynak listesine eklenir.
