# GpCode

Electron tabanlı macOS prototipi. Node.js 24 ile proje dizininde `npm ci`, ardından `npm start` çalıştır. Testler için `npm test`, Apple Silicon ve Intel paketleri için `npm run mac` kullan. Paketler imzasızdır ve Apple noter onayı yoktur.

1. Hesap ekle ile yerel bir ad belirle. ChatGPT sayfasında oturum aç. Her farklı hesap için tekrarla.
2. Modeli ChatGPT içinden seç. Kenar çubuğunda modeli ve kalan hakkı elle kaydet. Yenilenme zamanı geçince uygulama güncelleme ister.
3. Hesap kartıyla veya ⌘1–9 ile geçiş yap. Her hesabın kendi sohbeti açık kalır.

Her profil ayrı kalıcı Chromium depolama alanı kullanır. Profil adı, model ve kota bilgileri yerel profiles.json içinde düz metindir. Parolanı profil alanına yazma. Profil silme yerel oturum verilerini temizlemeyi dener. Uzaktaki hesabı silmez.

Tüm görünümler başlangıçta yüklenir ve bellek kullanır. Oturum süresi dolabilir. Yeni pencereler ve cihaz izinleri kapalıdır. Gömülü tarayıcıda giriş bazı sağlayıcılarca engellenebilir. Sohbet aktarımı, otomatik model seçimi ve canlı kota sorgulaması yoktur.
