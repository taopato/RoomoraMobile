# Roomora Mobile

Roomora, ev arkadaşlarının veya birlikte seyahat edenlerin ortak harcamalarını takip ettiği iOS ve Android uygulaması. Kira ve faturalarda ya da otel, yemek ve ulaşım giderlerinde ödeyen kişiyi ve paya katılan üyeleri seçebilirsiniz. Uygulama her üyenin borcunu, alacağını ve bekleyen ödemelerini gösterir.

[App Store](https://apps.apple.com/app/id6800784560) · [Google Play](https://play.google.com/store/apps/details?id=com.taopato.roomora)

| Ana sayfa | Giderler | Faturalar |
| --- | --- | --- |
| ![Roomora ana sayfası](media/store/home-tr-01-home.png) | ![Roomora gider listesi](media/store/home-tr-02-expenses.png) | ![Roomora fatura listesi](media/store/home-tr-05-bills.png) |

Ekranlardaki adlar ve tutarlar kurgusal demo verisidir.

- Fişi tarayıp satırları kontrol ederek harcamaya ekleme
- Ortak giderleri seçili üyelere dağıtma, kısmi ödeme bildirme ve onay takibi
- Faturaları, düzenli giderleri, taksitleri ve ortak ev notlarını izleme

## Mimari

```mermaid
flowchart LR
    Screens["Expo / React Native ekranları"] --> Session["AuthContext ve oturum deposu"]
    Screens --> Queries["TanStack Query"]
    Queries --> Client["Axios API istemcisi"]
    Session --> Client
    Client --> Backend["Roomora Backend · ASP.NET Core"]
    Backend --> Database[("SQL Server")]
    Backend --> OCR["Roomora OCR"]
```

`App.js` ekran geçişlerini, sorgu önbelleğini, temayı ve oturumu kurar. Ekranlar isteklerini `src/services/api.js` üzerinden gönderir. Bir ortak harcama girildiğinde API gideri ve kişi paylarını saklar. Mobil uygulama, bakiye ekranlarında sunucudan dönen net tutarları gösterir. Fiş fotoğrafı da API üzerinden OCR servisine gider.

[Harcama ve ödeme akışı](docs/ARCHITECTURE.md) · [ASP.NET Core API](https://github.com/taopato/RoomoraBackend) · [OCR servisi](https://github.com/taopato/RoomoraOCR)

## Kullanılanlar

| Alan | Teknoloji |
| --- | --- |
| Uygulama | React Native 0.86, Expo 57, React Navigation |
| Veri | TanStack Query, Axios |
| Test | Alan kuralları için Node betikleri, web çıktısı için Playwright |
| Yayın | EAS Build ve Submit, GitHub Actions, App Store ve Google Play |

## Yerel geliştirme

Node.js 22.13 veya üzeri gerekir. [`.env.example`](.env.example) dosyasını `.env` olarak kopyalayın ve `EXPO_PUBLIC_API_URL` değerini geliştirme API adresine ayarlayın. Native modülleri bir Expo development build ile deneyin.

```bash
npm ci
npm start
npm test
```

`npm test` ortak hesaplama ve yardımcı fonksiyon testlerini çalıştırır. Platform çıktıları ve EAS sürüm adımları [Mobil Sürüm Akışı](docs/MOBILE_RELEASE_FLOW.md) ile [yayın kontrol listesinde](docs/store/RELEASE_CHECKLIST.md) yer alır.
