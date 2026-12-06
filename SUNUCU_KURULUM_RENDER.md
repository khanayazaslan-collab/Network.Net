# Render dağıtımı

Uygulama MySQL/MariaDB kullanır (`mysql2`); Render'ın yerleşik PostgreSQL veritabanı bu uygulamayla uyumlu değildir. Render'da erişilebilir bir MySQL/MariaDB hizmeti kullanın ve servisi depo kökündeki `Dockerfile` ile oluşturun.

## Gerekli dağıtım ayarları

Render web servisinde aşağıdaki ortam değişkenlerini tanımlayın:

| Değişken                    | Değer                                                                                                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`              | MySQL bağlantı URL'si: `mysql://KULLANICI:PAROLA@HOST:3306/VERITABANI`. Sağlayıcının verdiği host ve veritabanı bilgilerini kullanın; URL'de özel karakter varsa kodlayın. TiDB Cloud için hostun sonunda `tidbcloud.com` olmalıdır. Uygulama bu host için otomatik olarak doğrulanmış TLS başlatır. |
| `NETWORK_OWNER_PASSWORD`    | İlk `Docka` sahibi için en az 12 karakterli güçlü parola. Kaynak koda veya herkese açık yapılandırmaya koymayın.                                                           |
| `NETWORK_EMAIL_CODE_SECRET` | E-posta kodlarını imzalamak için üretilmiş, en az 32 karakterli gizli değer. Üretildikten sonra saklayın ve değiştirmeyin.                                                 |

Docker konteyneri `pnpm db:migrate` komutunu HTTP sunucusundan önce kendisi çalıştırır. Bu nedenle `DATABASE_URL` Render web servisine ortam değişkeni olarak eklenmeli ve veritabanı servisi dış bağlantılara açık olmalıdır. İsteğe bağlı olarak Render'ın **Pre-Deploy Command** alanında da `pnpm db:migrate` çalıştırabilirsiniz; aynı migration'ların ikinci kez uygulanması güvenlidir. Migration başarısız olursa uygulama trafiğe başlamaz; Render deploy loglarında veritabanı bağlantısı veya migration hatası görünür.

Veritabanı şeması kurulduktan sonra uygulama açılışta `NETWORK_OWNER_PASSWORD` ile `Docka` hesabını ilk kez oluşturur. Hesap oluşturulamazsa Render loglarında `[network] protected owner seed failed` ve güvenli hata kodu görünür; parola veya bağlantı bilgisi loglanmaz. `/api/network/status` içindeki `databaseReady: false` veritabanının erişilemediğini, `databaseReady: true` ile `initialized: false` ise veritabanının yanıt verdiğini fakat henüz sahip/yönetici olmadığını gösterir.

## OAuth ve diğer isteğe bağlı servisler

`OAUTH_SERVER_URL`, Manus OAuth API'sinin **temel URL'sidir**; kod bu URL'ye `webdev.v1.WebDevAuthPublicService/ExchangeToken` ve `GetUserInfo` yollarını ekler. `MANUS_OAUTH_API_URL` aynı ayarın desteklenen Manus değişken adıdır. Bu deponun içinde OAuth sunucusunun canlı URL'si bulunmadığından değeri Manus proje yapılandırmanızdan alın; Render site adresini OAuth URL'si olarak kullanmayın. OAuth yapılandırılmadığında başlangıçta uyarı çıkar. NETWORK kullanıcı adı/e-posta ve parola girişi bu OAuth akışından ayrı çalışır.

Yeni hesap kaydı ve parola sıfırlama için ayrıca `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` gerekir. Üretimde kayıt için Turnstile kullanılıyorsa `CLOUDFLARE_TURNSTILE_SECRET_KEY` sunucu ortamında ve `EXPO_PUBLIC_TURNSTILE_SITE_KEY` Docker build argümanında eşleşmelidir. Bu servisler mevcut kullanıcı girişinin önkoşulu değildir.
