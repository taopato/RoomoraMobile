# Mobil akış

```mermaid
flowchart LR
    UI["Expo / React Native ekranları"] --> Auth["AuthContext ve güvenli oturum"]
    UI --> API["services/api.js"]
    UI --> State["Hook'lar ve alan yardımcıları"]
    State --> API
    API --> Backend["Roomora Backend API"]
    Backend --> OCR["Roomora OCR"]
    Backend --> DB[("SQL Server")]
```

`App.js` sağlayıcıları ve ekran geçişlerini kurar. Ana akışlar `src/screens/roomora` içinde, form ve ayrıntı ekranları `src/screens` altında durur. `src/services/api.js` HTTP isteklerini, `src/shared` ortak temayı, dil desteğini ve oturum yardımcılarını tutar. Borç hesabı telefonda yapılmaz, sunucudan gelen bakiye gösterilir.

## Harcamadan ödemeye

```mermaid
sequenceDiagram
    actor User as Kullanıcı
    participant App as Mobil uygulama
    participant API as Backend API
    participant DB as SQL Server
    User->>App: Tutarı, ödeyeni ve katılımcıları seçer
    App->>API: Harcama oluştur
    API->>DB: Harcamayı ve kişi paylarını kaydet
    API-->>App: Kaydedilen harcama
    App->>API: Giderler ve borç özeti
    API-->>App: İşlemler ve net bakiyeler
    User->>App: Ödeme bildirir
    App->>API: Ödeme bildirimi
    API-->>App: Karşı tarafın onayı beklenir
```

## Mağaza görselleri

`scripts/capture-demo-store.mjs` mağaza görsellerini yerel web çıktısından ve örnek API yanıtlarından üretir. Betik canlı API'ye veya gerçek bir hesaba bağlanmaz.
