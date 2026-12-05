# Premium iyzico yayına hazırlığı

## Plan fiyatları

Her seviye için aylık ve yıllık olmak üzere altı `TRY` / `RECURRING` plan gerekir:

| Plan | Tutar | Faturalama aralığı |
| --- | ---: | --- |
| NETTER aylık | 40 TL | MONTHLY |
| NETTER yıllık | 432 TL | YEARLY |
| NETWORKER aylık | 120 TL | MONTHLY |
| NETWORKER yıllık | 1.224 TL | YEARLY |
| NETRUNNER aylık | 250 TL | MONTHLY |
| NETRUNNER yıllık | 2.250 TL | YEARLY |

## Sunucu ayarları

İyzico API anahtarı, gizli anahtarı ve merchant ID değerlerini yalnızca sunucunun gizli `.env.ngrok` dosyasına yazın. Sandbox anahtarlarıyla `IYZICO_BASE_URL=https://sandbox-api.iyzipay.com` kullanıp `pnpm premium:iyzico:plans` komutunu çalıştırın. Komut NETWORK Premium ürününü ve altı doğru tutarlı planı iyzico'da oluşturur, referanslarını `.env.ngrok` dosyasına kaydeder; sonraki çalıştırmalarda plan tutarlarını kontrol edip yanlış veya farklı ortama ait referansları yeniler. Canlı ortamda canlı anahtarlarla `IYZICO_BASE_URL=https://api.iyzipay.com` ayarlayıp komutu tekrar çalıştırın.

`NETWORK_PUBLIC_URL`, iyzico'nun erişebildiği, sabit HTTPS site adresi olmalıdır. İyzico panelindeki **Merchant Subscription Notifications** adresi şu olmalıdır:

```text
https://<NETWORK_PUBLIC_URL>/api/network/premium/iyzico/webhook
```

Ödeme formu çağrılmadan önce sunucu iyzico plan tutarını ve aylık/yıllık aralığını sorgulayıp katalogdaki fiyatla karşılaştırır. Uyuşmayan planla ödeme başlatmaz. Kart numarası NETWORK sunucusuna gönderilmez; yalnızca iyzico'nun barındırdığı ödeme formu kullanılır.

iyzico plan API'si mevcut bir planın fiyatını veya yenileme aralığını güncellemez; yalnızca ad ve deneme süresi değiştirilebilir. Script fiyatı uyuşmayan plan için yenisini oluşturup yeni referansı kaydeder. Eski planı silmez; etkin aboneliğe bağlı planlar zaten silinemez. `recurrenceCount` gönderilmediği için abonelik kullanıcı iptal edene kadar seçilen aralıkta yenilenir.

## Dağıtım sırası

1. Önce sandbox anahtarlarını ekleyip `pnpm premium:iyzico:plans` komutuyla sandbox ürün ve planlarını oluşturun.
2. İyzico panelinde `X-IYZ-SIGNATURE-V3` abonelik webhook imzasını etkinleştirip yukarıdaki bildirim adresini kaydedin.
3. Ödeme başlatma, başarılı/başarısız callback, yenileme webhook'u ve iptal akışlarını sandbox'ta doğrulayın.
4. Canlı anahtarları, canlı plan referanslarını ve sabit HTTPS adresini `.env.ngrok` dosyasına yazın.
5. `drizzle/0006_premium_payments.sql` veritabanı migration'ını uygulayın; sonra backend ve web dağıtımını güncelleyin.

Mobil uygulama iyzico'nun güvenli ödeme sayfasını sistem tarayıcısında açar. Ödeme kodundaki native değişiklikler nedeniyle mobil dağıtım için yeni APK gerekir; OTA tek başına mevcut APK'lara ödeme tarayıcısı kodunu ekleyemez.
