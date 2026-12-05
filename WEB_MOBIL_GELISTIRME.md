# NETWORK web ve mobil geliştirme

Web sürümü ve mobil uygulama aynı Expo Router kaynaklarını kullanır; geliştirme sunucuları ve giriş noktaları ayrıdır.

## Web

- `localhost.cmd` Docker ile MySQL ve web/API sunucusunu başlatır.
- Web adresi: `http://localhost:3000`
- Üretim web sunucusu hem web arayüzünü hem de API'yi aynı porttan sunar.

## Mobil

- Web ve API konteynerleri çalışır durumdayken `mobile_windows.cmd` dosyasını çalıştır.
- Expo/Metro mobil geliştirme sunucusu `8081` portunda açılır. Telefonla ekrandaki QR kodu Expo Go'dan tara.
- Telefon ve bilgisayar aynı yerel ağa bağlı olmalı. Mobil uygulama Metro adresindeki bilgisayar IP'sini bulup API için `3000` portunu kullanır.
- Android emülatörü için `npm run mobile:android`; iOS simülatörü için `npm run mobile:ios` kullanılabilir.
- `npm run dev` mobil Expo sunucusunu başlatır. Web'i açmak için `localhost.cmd` çalışır durumda olmalı.

## Mobil paket

EAS Android APK profili `eas.json` içinde `preview` olarak tanımlı. Android APK üretmek için Expo hesabı oturumu ve EAS Build gerekir: `npx eas-cli build --platform android --profile preview`.

## Mobil API adresini elle belirleme

Metro bilgisayar adresini otomatik iletemezse Expo başlatmadan önce `EXPO_PUBLIC_API_BASE_URL` değerini `http://BILGISAYAR_IP:3000` olarak ayarla. Üretim derlemesinde `NETWORK_PUBLIC_URL` veya `EXPO_PUBLIC_API_BASE_URL`, HTTPS API alan adına ayarlanabilir.
