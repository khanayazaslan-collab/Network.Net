# Android ve web OTA güncellemeleri

## JavaScript / ekran / metin değişiklikleri

1.0.6 Android build'i `expo-updates` production kanalına bağlıdır. Uygulama açılışında, ön plana geldiğinde ve açık kaldığı sürece 15 dakikada bir EAS Update sunucusunu kontrol eder. Yeni uyumlu JS/asset sürümü bulursa güncellemeyi indirir, üstte durum gösterir ve otomatik yeniden açılarak sürümü uygular. Kullanıcının APK'yı yeniden indirmesi gerekmez. Bağlantı yoksa kurulu sürüm çalışmaya devam eder; internet gelince kontrol tekrar edilir.

Yayımlamak için:

```sh
eas update --channel production --environment production --message "Sürüm notu"
```

Bu kanal aynı `runtimeVersion` değerine sahip yüklemelere dağıtım yapar. Uygulama kapalıyken Android'e anlık OS bildirimi gönderilmez; yeni sürüm uygulama açıldığında/ön plana geldiğinde algılanır. Uygulama kapalıyken anlık push bildirimi için FCM credentials gerekir; proje FCM yapılandırması henüz tamamlanmadı.

## Native değişiklikler ve APK

React Native WebRTC gibi yeni native modül, Android izni veya uygulama kimliği değişikliği OTA paketiyle eklenemez. Bu değişikliklerde yeni imzalı APK gerekir. EAS production profili `buildType: apk` kullanır. Var olan kullanıcıların üzerine kurulum için applicationId ve imza anahtarı aynı kalmalı, Android `versionCode` artırılmalıdır.

Doğrudan APK dağıtımında Android, dış kaynaktan APK kurulumunda kullanıcının sistem kurulum onayını ister; normal uygulamalar bu sistem onayını sessizce geçemez. Bu izin ve kurulum adımı yalnızca native APK güncellemelerinin istisnasıdır; OTA ile taşınabilen sonraki JS/asset güncellemelerinde APK indirilmez.

Eski kurulumda `expo-updates` bulunmuyorsa, ilk kez bu OTA istemcisini içeren 1.0.6 APK elle kurulmalıdır. Daha sonra uyumlu JS/asset sürümleri otomatik gelir.
