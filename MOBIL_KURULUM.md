# NETWORK mobil uygulaması

NETWORK tek bir Expo Router kod tabanından web ve Android/iOS uygulaması üretir. Web sunucusu ile mobil geliştirme sunucusu farklı portlarda çalışır.

## Telefonda geliştirme sürümünü aç

1. Bilgisayarda Docker Desktop açık olsun; `localhost.cmd` ile web/API ve veritabanını başlat.
2. Bilgisayar ve telefon aynı Wi-Fi ağına bağlıyken `mobile_windows.cmd` dosyasını çalıştır.
3. Telefonda Expo Go'yu açıp terminalde gösterilen QR kodu tara.
4. Metro `8081`, web/API `3000` portunu kullanır. Mobil uygulama API için Metro adresindeki bilgisayar IP'sini otomatik kullanır.

Android emülatörü için `npm run mobile:android`, Mac üzerindeki iOS simülatörü için `npm run mobile:ios` kullanılabilir. Bu komutlar native kodu Expo Go/dev build üzerinden açar; Expo Go ile Android APK üretilmez.

## Android APK

`eas.json` içindeki `preview` profili imzalı test APK'sı için yapılandırılmıştır. APK derlemek için Expo hesabı ve EAS Build gerekir:

```powershell
npx eas-cli build --platform android --profile preview
```

Bir dağıtım APK'sı için `production` profili kullanılabilir. Mobil release derlemesinde `NETWORK_PUBLIC_URL` veya `EXPO_PUBLIC_API_BASE_URL` değerini uygulamanın HTTPS API adresine ayarla; `localhost` ya da geçici yerel IP kullanma.

## Yerel web

Web uygulaması ve API `http://localhost:3000` adresinde çalışır. Ayrıntılar için [WEB_MOBIL_GELISTIRME.md](WEB_MOBIL_GELISTIRME.md) dosyasına bak.
