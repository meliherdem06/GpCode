# GpCode

Birden çok hesabı ayrı oturumlarda açık tutan macOS uygulaması. MIT lisanslıdır. OpenAI ile resmî bir bağlantısı yoktur.

## Kurulum

Node.js 24 ve güncel Codex CLI kullanın. Terminalde `npm install -g @openai/codex` ile kurabilir, `codex --version` ile doğrulayabilirsiniz. Kaynaktan çalıştırmak için `npm ci` ve `npm start` komutlarını kullanın. Finder üzerinden başlatıldığında CLI bulunamazsa terminalden çalıştırın. `npm test` testleri, `npm run mac` Apple Silicon ve Intel paketlerini oluşturur. Paketler imzasızdır ve Apple noter onayı yoktur.

## Codex

1. Hesap ekleyip bir yerel ad verin. **Codex aç** ve **ChatGPT ile Codex’e bağlan** düğmelerine basın. Tarayıcıda doğru hesabı seçin. Her profil için giriş işlemini sırayla tamamlayın. Paneldeki e-postayı kontrol edin.
2. Listeden modeli seçin ve mesajınızı ⌘ Enter ile gönderin. Kartlara tıklayarak veya ⌘1–9 ile geçiş yapın. Her profil ayrı bir Codex süreci kullanır. Sohbet, taslak ve model seçimi bellekte tutulur ve uygulama kapanınca sıfırlanır.
3. Kalan yüzdeler ve yenilenme zamanları Codex app-server üzerinden gelir. Uygulama bağlantıda, beş dakikada bir, tur sonunda ve limit bildirimlerinde yeniden sorgular. **Yenile** ile elle de sorgulayabilirsiniz. Sonuçlar hesap planına bağlıdır. Bunlar ChatGPT web mesaj haklarını göstermez.

## Web

ChatGPT web görünümünde her profil ayrı Chromium depolama alanı kullanır. Web girişi Codex girişinden bağımsızdır. Modeli web menüsünde seçin. Profildeki web modeli ve kalan hak alanları manuel notlardır. Gömülü giriş bazı sağlayıcılarda engellenebilir. Tüm profiller bellekte yer kaplar. Yeniden giriş veya ağ gecikmesi yaşanabilir.

## Gizlilik

Profil adı ve manuel notlar Electron userData içindeki profiles.json dosyasında saklanır. Codex her profil için ayrı bir CODEX_HOME kullanır. Oturum bilgileri bu dizinde yerel dosyada saklanır. Bu dizini paylaşmayın. Mesajlar seçilen hesapla OpenAI'a iletilir. Codex boş çalışma dizini ve salt okunur ayarlarla başlar. Proje düzenleme desteği yoktur. Profil silmek yerel oturumları kaldırır. Uzak hesabı silmez.

Teknik referanslar [Codex App Server](https://developers.openai.com/codex/app-server/) ve [T3 Code CodexProvider](https://github.com/pingdotgg/t3code/blob/14b7f4a9/apps/server/src/provider/CodexProvider.ts).
