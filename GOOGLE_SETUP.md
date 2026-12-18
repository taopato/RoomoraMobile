# Roomora Google ve Apple ile oturum açma

Roomora mobilde Google'ın yerel oturum açma SDK'sını ve iOS'ta Apple Authentication SDK'sını kullanır. İki sağlayıcının mevcut backend uç noktaları kimlik belirteçlerini doğrular. İlk başarılı oturumda hesap açılır, mevcut hesaplar aynı doğrulanmış e-posta ile oturum açar.

## Mobil ortam değişkenleri

EAS üretim ortamında ve yerel geliştirme için git tarafından dışlanan `.env.local` dosyasında şu değerleri ayarlayın.

- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: Backend için Web application istemci kimliği.
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`: `com.taopato.roomora` iOS istemci kimliği.
- `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`: `com.taopato.roomora` Android istemci kimliği.

Bu kimlikler açık OAuth istemci kimlikleridir. OAuth istemci sırları, sunucu anahtarları ve parolalar mobil uygulamaya eklenmez. iOS geri dönüş URL şeması iOS Google istemci kimliğinden otomatik oluşturulur. Google girişi için Expo Go yerine yerel geliştirme veya mağaza derlemesi gerekir.

## Google Cloud

Mevcut OAuth projesinde web, Android ve iOS istemcilerini kullanın. Android istemcileri Play Console'daki geçerli ve önceki uygulama imzalama sertifikalarının SHA-1 değerleriyle eşleşmelidir. EAS imzalı APK'yı doğrudan test etmek için yükleme sertifikasına ait ayrı bir Android istemcisi gerekir. OAuth izin ekranının üretim erişiminde olduğundan emin olun.

## Backend

Üretim sunucusundaki `GOOGLE_CLIENT_ID` web istemci kimliği olmalıdır. Mobil SDK, Google'ın doğrulanabilir kimlik belirtecini bu sunucu istemci kimliği için ister. `APPLE_BUNDLE_ID` iOS bundle kimliğiyle eşleşmelidir. Üretim ayarlarını sunucunun korumalı ortam dosyasından yönetin.

Google ve Apple kimlik belirteçleri `/api/Auth/GoogleLogin` ve `/api/Auth/AppleLogin` üzerinden Roomora oturumuna dönüştürülür.

## Yayın

Yerel SDK ve iOS URL şeması değişiklikleri yeni mağaza derlemesi gerektirir. Önce Android ve iOS derlemelerini gerçek cihazlarda doğrulayın, ardından mağaza incelemesine gönderin.
