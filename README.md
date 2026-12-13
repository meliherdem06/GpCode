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

Profil adı ve manuel notlar Electron userData içindeki profiles.json dosyasında saklanır. Codex her profil için ayrı bir CODEX_HOME kullanır. Oturum bilgileri bu dizinde yerel dosyada saklanır. Bu dizini paylaşmayın. Mesajlar seçilen hesapla OpenAI'a iletilir. Codex boş çalışma dizini ve salt okunur ayarlarla başlar. Yazma izni profil başına uygulama oturumu boyunca geçerlidir. Terminal bu izinlerden bağımsız olarak Mac kullanıcı hesabının yetkileriyle çalışır. Profil silmek yerel oturumları kaldırır. Uzak hesabı silmez.

Teknik referanslar [Codex App Server](https://developers.openai.com/codex/app-server/) ve [T3 Code CodexProvider](https://github.com/pingdotgg/t3code/blob/14b7f4a9/apps/server/src/provider/CodexProvider.ts).

## GpCode 0.3 çalışma alanı

**Codex aç → Proje aç** ile güvendiğiniz bir klasör seçin. Klasör seçimi profil başına saklanır. Klasör değiştirmek o profildeki terminalleri ve geçici sohbetleri kapatır. Yeni sohbet açabilir, açık sohbetlere dönebilir, çalışan yanıtı durdurabilir ve görsel ekleyebilirsiniz. **Salt okunur** düğmesi ile Codex için proje düzenlemeyi etkinleştirebilirsiniz. Her işlem için ayrı onay sorulmaz.

- **Terminal** panelinde macOS giriş kabuğunuz açılır. Control + ters tırnak ile paneli gizleyip açın. Gizlenen sekmeler çalışmaya devam eder. Son 5000 satır bellekte tutulur. Seçili çıktıyı **Seçimi ekle** ile mesaj taslağına alın. Kullanıcı dosyaları ve kabuk ayarları profiller arasında ortaktır.
- **Dosyalar** ile klasörleri ve 512 KB altındaki metin dosyalarını görüntüleyin. Bir dosyayı mesaja eklemeden önce içerdiği gizli bilgileri kontrol edin.
- **Git** panelinde durum ve diff inceleyebilir, tüm değişiklikleri hazırlayabilir, commit oluşturabilir ve origin'e gönderebilirsiniz. **PR aç** için oturum açılmış GitHub CLI gerekir. **Worktree oluştur** seçili deponun yanında yeni bir dal ve klasör oluşturur. Bu klasörü Proje aç ile seçin.
- **Cihaz** paneli yerel simülatörleri listeler. Cihazı başlatın ve hazır olunca **Yenile** düğmesine basın. Ekran görüntüleri panel açıkken yaklaşık saniyede bir yenilenir. Paneli gizlemek cihazı kapatmaz. Görüntüyü taslağa eklemek için **Ekranı mesaja ekle** seçeneğini kullanın ve metin girin. Görsel ancak mesajı gönderdiğinizde modele iletilir.

### Cihaz gereksinimleri

- iOS için Xcode ve kurulu bir Simulator runtime gerekir. Başlatma, kapatma, ekran önizlemesi ve açık/koyu tema desteklenir. Dokunma işlemleri için Apple Simulator penceresini kullanın.
- Android için Android Studio'da bir AVD oluşturun. SDK Platform-Tools ve Android Emulator kurun. Varsayılan konum `~/Library/Android/sdk`. Alternatif olarak ANDROID_HOME veya ANDROID_SDK_ROOT ayarlayın. Önizlemede tıklama, sürükleme, geri, ana ekran ve son uygulamalar desteklenir.

### Terminalden kullanım

Kaynak klasöründe `npm ci` ve `npm link` çalıştırın. Profil oluşturmak için önce masaüstü uygulamasını kullanın. `gpcode` seçilen profilin CODEX_HOME diziniyle resmi Codex terminal arayüzünü mevcut klasörde başlatır. CLI ve masaüstü sohbet geçmişi ayrıdır. CLI seçimi masaüstündeki aktif hesabı değiştirmez.

```sh
gpcode accounts
gpcode switch 2
gpcode login
gpcode models
gpcode limits
gpcode
```

Özel veri yolu için GPCODE_DATA ayarlanabilir. Bu sürümde uzak sunucu, telefon istemcisi, fiziksel cihaz yönetimi ve cihazı doğrudan yöneten ajan araçları bulunmaz.
