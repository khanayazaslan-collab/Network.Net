# NETWORK 1.0.6 — kurulum ve hazır olma durumu

Bu kaynakta 1.0.6 sürüm numarası, oda sahibi moderasyonu, kulüp metin kanalları, yorumlar, bildirim merkezi/push kayıt uçları, doğrudan arama davet akışı ve Turnstile kayıt doğrulaması için kod hazırlandı. Migration `drizzle/0007_social_launch.sql` yeni tablo ve indeksleri oluşturur. Bu doküman tek başına canlıya alındığını veya mobil APK üretildiğini göstermez.

## Turnstile anahtarları

1. Cloudflare panelinde sitenin alan adı için bir Turnstile widget oluşturun.
2. Site key'i `.env` dosyasına `EXPO_PUBLIC_TURNSTILE_SITE_KEY=...` olarak ekleyin.
3. Secret key'i yalnızca sunucu `.env` dosyasına `CLOUDFLARE_TURNSTILE_SECRET_KEY=...` olarak ekleyin. Bu secret'ı mobil pakete veya istemci değişkenine koymayın.
4. Web için yeniden image/build alın; bu anahtar statik web bundle'ına derleme anında girer. Sunucu ortamını da güncelleyip API sürecini yeniden başlatın. Anahtarlar boşken kayıt ekranında CAPTCHA devre dışıdır; secret tanımlanıp site key eksik bırakılırsa kayıt doğrulaması geçemeyeceğinden ikisini birlikte ayarlayın.

## Android push kurulumu (FCM hazır değil)

Push kaynak kodu Expo Push token'ı alır ve sunucu bildirim olaylarını Expo Push Service'e gönderir. Android'de gerçek cihaz push'u için Firebase projesi ve FCM v1 servis hesabı gerekir:

1. Firebase Console'da Android uygulamasını bu projedeki `android.package` kimliğiyle kaydedin ve FCM v1'i etkinleştirin.
2. Servis hesabı JSON anahtarını EAS projesinin Android credentials/push credentials bölümüne güvenli biçimde yükleyin; JSON'u kaynak kontrolüne veya sohbet mesajlarına koymayın.
3. `eas.json` production/preview profiliyle native APK oluşturun, gerçek Android cihazda izin verip token kaydını doğrulayın. OTA, FCM native yapılandırmasını ekleyemez.
4. iOS dağıtımı için ayrıca Apple Developer APNs anahtarı ve iOS imzalama gerekir.

FCM ve APNs credentials henüz hazır olmadığından uzak push teslimatı bu çalışma alanında doğrulanmadı. Bildirim olayları sunucuda oluşur; uygulama içi bildirim merkezi için push credential şart değildir.

## Mobil aramalar

Arama daveti mesaj/oda API'si eklendi; mevcut WebRTC oda istemcisi `app/room/[id].web.tsx` içindedir. Native `app/room/[id].tsx` halen bilgilendirme ekranıdır. Mobilde ses/video araması çalışır kabul edilmemelidir. Expo SDK 57 için uyumlu native WebRTC modül/plugin sürümü seçilip custom dev client/APK ile entegre edilmeden mobil arama tamamlanmış sayılmaz. Bu native entegrasyon olmadan kullanıcıya arama butonunu etkinleştirerek yayınlamayın.

## Sürümün yayınlanması

1. Önce yedek alın ve `drizzle/0007_social_launch.sql` migration'ını hedef DB üzerinde uygulayın.
2. API ve web imajını bu kaynakla derleyip staging ortamında kayıt, akış yorum/beğeni, bildirim, kulüp erişim denetimi ve oda moderasyonu kontrollerini yapın.
3. Web/API'yi dağıtın. Bu işlem çalışan bir Docker/Node süreci için yeniden başlatma veya container değiştirme gerektirir; burada canlı sunucuya dokunulmadı.
4. Android native izinleri ve `expo-notifications` plugin'i değiştiği için imzalı 1.0.6 APK oluşturun; mevcut kurulumlara aynı applicationId/imza ile gönderin. Native izin/module değişiklikleri OTA ile gelmez.
5. APK kurulduktan sonra yalnızca uyumlu JS/asset güncellemeleri EAS `production` kanalında OTA olarak gönderilebilir. OTA için EAS hesabı/credentials ve yayımlama yetkisi gerekir.

## Eksik kalan 1.0.6 notları

- Discord benzeri kulüplerin metin kanalı hazır; ses kanalı mevcut web oda sistemini kullanır. Native ses/video oda istemcisi henüz yoktur.
- Push token ve ses tercihi uçları vardır; Firebase/APNs dağıtım credentials'ı beklenmektedir.
- VFX/özel ses efektleri tüm beğeni, yorum, arama ve oda olaylarına eklenmiş/doğrulanmış değildir. Ayardaki ses tercihi push bildiriminin varsayılan sesini yönetir.
- Turnstile kodu vardır; gerçek Cloudflare anahtarları henüz verilmediği için CAPTCHA canlı doğrulaması etkin değildir.

## Native WebRTC and calls

The 1.0.6 room route now uses `react-native-webrtc` for native Android/iOS voice and video. This requires a custom EAS APK/IPA; it is not available in Expo Go and cannot be delivered through OTA. The configured package/plugin are based on Expo's official SDK 57 WebRTC example. A local prebuild-config check succeeds, but the native build and real-device call still need to be performed before distribution.

For calls across restrictive NAT/firewall networks, deploy Coturn with REST authentication. Set `NETWORK_TURN_URLS` to comma-separated `turn:`/`turns:` URLs and `NETWORK_TURN_SHARED_SECRET` to the same value as Coturn `static-auth-secret`; the API mints per-account credentials valid for ten minutes. If these remain empty, clients use STUN only and some network pairs cannot establish media.

## Local event sounds

Original short WAV cues and animated event feedback are included for likes, comments, notifications, calls, and room entry/exit. “Bildirim sesleri” controls audio; native devices also receive light haptic feedback. Remote notification delivery still needs Firebase FCM v1 (Android) and Apple APNs (iOS) credentials in EAS.
