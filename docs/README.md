# GpCode kullanım kılavuzu

[Kurulum ve indirme](../README.md#install)

**Türkçe arayüz** — Windows x64 ve Apple Silicon’da **Settings → General → Language → Türkçe** seçin. İngilizceye dönmek için **Ayarlar → Genel → Dil → English** yolunu kullanın. Bazı gelişmiş ayarlar ve sağlayıcı mesajları İngilizce kalabilir. Dil listesinde Türkçe görünmüyorsa uygulamayı güncelleyin. Intel Mac’te Atölye zaten Türkçedir.

## GpCode ile çalışma

GpCode, macOS ve Windows için açık kaynaklı bir geliştirme ortamıdır. Bir proje klasörü açın, Codex veya Claude Code’dan bir değişiklik isteyin. Sohbetin yanında dosyaları ve Git farklarını inceleyebilir, terminalde testleri çalıştırabilirsiniz.

![GpCode çalışma alanında proje sohbetleri, kodlama ajanı ve Git farkları](../.github/readme/workspace.png)

*GpCode’un kenar çubuğu ve stilleriyle hazırlanmış temsili önizleme. Sohbet ve kod değişiklikleri örnektir.*

### Proje araçları

Bir proje açıp sol panelden **Görev merkezi**’ni seçin. Sohbetleri başlığa veya duruma göre arayabilir, çalışan görevleri durdurabilir ve onay bekleyen sohbetleri açabilirsiniz.

- **Karşılaştır** ile aynı soruyu iki modele veya hesaba gönderin. **Ajan ekibi** ile mimar, kod inceleme ve test uzmanı rollerine model seçin. Karşılaştırma iki, ekip üç istek kullanır. Bulguları birleştirmek için bir ek istek gerekir.
- **Hesaplar** üzerinden kalan limitleri karşılaştırın. **Sohbet taşı** ile son 12 mesajdan en fazla 8.000 karakteri gözden geçirip başka bir modelle devam edin.
- **Proje hafızası** açıkken kaydettiğiniz notlar yeni mesajlarla modele gönderilir. Notlara parola veya anahtar eklemeyin.
- **Proje haritası** üzerinden bir dosyanın bağımlılıklarını ve o dosyayı kullanan kaynakları inceleyin.
- **Hata düzelt** ile hata çıktısını düzenleyip yeni bir sohbet başlatın. **Geri al** için sağlayıcı desteği ve hazır bir kontrol noktası gerekir. Geri yükleme, sonraki elle düzenlemelerin üzerine yazabilir.

[Görev merkezi ekranı](../.github/readme/2.0/tasks.png) · [Proje araçları ve kullanım sınırları](./desktop-update.md) · [Ajan ekibi ekranı](../.github/readme/2.0/team.png) · [Proje haritası ekranı](../.github/readme/2.0/map.png)

### Kurulum ve cihazlar

İki sistem aynı masaüstü arayüzünü ve proje kodunu kullanır. Windows kurulumu için GpCode sürümlerinden x64 EXE’yi çalıştırın. Önceki Windows kurulumunun profilleri aynı kullanıcı dizininde kalır. Intel Mac’te Atölye kullanılır.

Windows’ta PowerShell terminali ve Android SDK kullanılabilir. iPhone simülatörü için macOS, Xcode ve bir iOS çalışma zamanı gerekir. Windows’ta Android Studio ile bir sanal cihaz oluşturun. AndroidManifest.xml bulunan standart Android projelerinde Device paneli otomatik açılır ve yerel bir sanal cihaz seçilir. Android SDK konumunu gerektiğinde ANDROID_HOME değişkeniyle belirtin.

[Depo düzeni, derleme ve testler](development.md)

GpCode, [T3 Code 0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) tabanlı bağımsız bir uygulamadır. T3 Tools ile bağlantısı yoktur. İstemci ve yerel sunucu [MIT lisansıyla](../LICENSE-T3-Code) dağıtılır.

Proje kökünde veya ios altında Xcode projesi, çalışma alanı ya da StoreKit dosyası bulunduğunda sağdaki **Device** paneli otomatik açılır. Diğer projelerde sağ panelden **Device** seçin. İlk sekme uygun bir yerel iPhone’a otomatik bağlanır. Diğer cihazlar için **+ → Device** kullanın. Önizleme sağda açılır. Video gelmezse GpCode yerel iPhone ekranını Xcode ile aralıklı olarak yeniler. Xcode ve kurulu bir iOS runtime gerekir. Node, Expo Device Hub ve agent-device pakete dahildir. İlk dokunmada XCTest yardımcısının derlenmesi birkaç dakika sürebilir.

**İzinler** — Yeni çalışma alanında cihaz desteği ve ajanların cihaz erişimi açıktır. Ajanlar cihaz ekranını görebilir ve kontrol edebilir. Settings → Devices bölümünde kapatabilirsiniz. Yeni sohbetlerde T3 Code’un varsayılanı Full access’tir. Komutlar ve dosya değişiklikleri ek onay olmadan çalışabilir. Model menüsünden Permissions seçerek değiştirebilirsiniz. macOS ve Xcode sistem izinleri geçerlidir.

**Geçiş** — İlk kurulumda mevcut ChatGPT giriş dosyaları bu Mac’te ayrı hesap klasörlerine kopyalanır. Oturum yenilemek için Settings → Providers kullanın. Eski sohbetler ve API profilleri GpCode → Önceki sohbetler ve hesaplar menüsünde kalır. Yeni sohbetler ayrı bir veritabanında tutulur. Intel Mac’te önceki Atölye arayüzü kullanılır.

## Önceki sohbetler ve Intel Mac · Atölye

Yanıtlar ChatGPT, Claude ve Gemini’de geldikçe görünür. Beklerken **Düşünülüyor…** yazar. Codex işlem bilgisi gönderdiğinde komut, dosya veya araç durumu gösterilir. Geçmişi okumak için yukarı kaydırınca sohbet yerinde kalır.

Sol sütunda dosyalar ve sohbetler, ortada sekmeli editör ve terminal, sağda sohbet bulunur. Mesajın altındaki hesap ve model menülerinden geçiş yapabilirsiniz. Farklı hesaba geçildiğinde önceki mesaj metinlerini göndermek için ilk istekte onay sorulur. Yeni sohbet boş başlar. Araç çıktıları ve eski görseller aktarılmaz. Yeni sağlayıcının bağlam sınırları geçerlidir.

**Ortak sohbetler** klasör seçmeden de çalışır. Her klasörün kendi geçmişi vardır. **Akıl yürütme** menüsü seçili modelin desteklediği seviyeleri gösterir. Seçim hesap, çalışma alanı ve model için kaydedilir.

**Sıkıştır** veya `/compact` ile seçili modele önceki konuşmanın metnini özetletebilirsiniz. Bu işlem kota kullanır ve ücretli olabilir. Önceki mesajlar yerel arşivde kalır. Sonraki isteklere özet ve yeni mesajlar eklenir. Özet bazı ayrıntıları atlayabilir.

**Claude / Gemini** düğmesiyle kendi Anthropic veya Gemini API anahtarınızı ekleyin. Anahtar Electron safeStorage ile şifrelenir. Desteklenen modeller sağlayıcıdan alınır. API ücreti abonelikten ayrı olabilir. Sohbet, görsel ve **Mesaja ekle** ile açık dosya metni desteklenir. Bu bağlantılarda otomatik dosya düzenleme, komut çalıştırma, ajanlar ve kota yüzdesi sunulmaz. Bunlar için ChatGPT ile Codex kullanın.

## ChatGPT ile giriş

1. **ChatGPT ile giriş yap** düğmesine bas. Tarayıcıda OpenAI girişini tamamla. İkinci hesap için **＋ ChatGPT hesabı** düğmesine basıp tarayıcıda diğer hesabı seç.
2. Mesaj kutusunun altındaki **Model** menüsünden hesabının desteklediği modeli seç. Modeller yüklenemezse **Modelleri yeniden yükle** düğmesini kullan. Mesajını ⌘ Enter ile gönder. Sol panelden veya ⌘1–9 ile hesap değiştir. Her profil ayrı bir Codex süreci kullanır.
3. Kalan yüzdeler ve yenilenme zamanları Codex app-server üzerinden gelir. Uygulama bağlantıda, beş dakikada bir, tur sonunda ve limit bildirimlerinde yeniden sorgular. **Yenile** ile elle de sorgulayabilirsiniz. Sonuçlar hesap planına bağlıdır. Bunlar ChatGPT web mesaj haklarını göstermez.

## Web

ChatGPT web görünümünde her profil ayrı Chromium depolama alanı kullanır. Web girişi Codex girişinden bağımsızdır. Modeli web menüsünde seçin. Profildeki web modeli ve kalan hak alanları manuel notlardır. Gömülü giriş bazı sağlayıcılarda engellenebilir. Tüm profiller bellekte yer kaplar. Yeniden giriş veya ağ gecikmesi yaşanabilir.

## Gizlilik

Profil adı ve manuel notlar Electron userData içindeki profiles.json dosyasında saklanır. Codex her profil için ayrı bir CODEX_HOME kullanır. Oturum bilgileri bu dizinde yerel dosyada saklanır. Bu dizini paylaşmayın. Mesajlar ve ekler seçilen modele göre OpenAI, Anthropic veya Google’a iletilir. Codex boş çalışma dizini ve salt okunur ayarlarla başlar. Ortak projede hesap değişince yazma izni sıfırlanır. Terminal bu izinlerden bağımsız olarak Mac kullanıcı hesabının yetkileriyle çalışır. Profil silmek yerel oturumları kaldırır. Uzak hesabı silmez.

Teknik referanslar [Codex App Server](https://developers.openai.com/codex/app-server/) ve [T3 Code CodexProvider](https://github.com/pingdotgg/t3code/blob/14b7f4a9/apps/server/src/provider/CodexProvider.ts).

## Çalışma alanı

**Proje aç** ile güvendiğiniz bir klasör seçin. Klasör ve terminal oturumları hesaplar arasında ortaktır. Klasör değiştiğinde açık terminaller kapanır. Projeyi yeniden seçtiğinizde sohbetleri geri gelir. Yeni sohbet açabilir, açık sohbetlere dönebilir, çalışan yanıtı durdurabilir ve görsel ekleyebilirsiniz. **Salt okunur** düğmesi ile Codex için proje düzenlemeyi etkinleştirebilirsiniz. Her işlem için ayrı onay sorulmaz.

- **Terminal** panelinde macOS giriş kabuğunuz açılır. Control + ters tırnak ile paneli gizleyip açın. Gizlenen sekmeler çalışmaya devam eder. Son 5000 satır bellekte tutulur. Seçili çıktıyı **Seçimi ekle** ile mesaj taslağına alın. Kullanıcı dosyaları ve kabuk ayarları profiller arasında ortaktır.
- **Dosyalar** ile klasörleri ve 512 KB altındaki metin dosyalarını görüntüleyin. Bir dosyayı mesaja eklemeden önce içerdiği gizli bilgileri kontrol edin.
- **Git** panelinde durum ve diff inceleyebilir, tüm değişiklikleri hazırlayabilir, commit oluşturabilir ve origin'e gönderebilirsiniz. **PR aç** için oturum açılmış GitHub CLI gerekir. **Worktree oluştur** seçili deponun yanında yeni bir dal ve klasör oluşturur. Bu klasörü Proje aç ile seçin.
- **Cihaz** paneli yerel simülatörleri listeler. Cihazı başlatın ve hazır olunca **Yenile** düğmesine basın. Ekran görüntüleri panel açıkken yaklaşık saniyede bir yenilenir. Paneli gizlemek cihazı kapatmaz. Görüntüyü taslağa eklemek için **Ekranı mesaja ekle** seçeneğini kullanın ve metin girin. Görsel ancak mesajı gönderdiğinizde modele iletilir.

### Cihaz gereksinimleri

- **Cihaz** panelinde bir iPhone seçin. Kapalı cihaz otomatik başlar. İlk cihaz zaten seçiliyse **Başlat** düğmesine tıklayın. Açık cihazı yeniden göstermek için **Yeniden bağlan** düğmesini kullanın. Önizleme kendiliğinden gelir. Xcode ve bir iOS runtime gerekir. Kurulum için Xcode → Settings → Components bölümünü kullanın.
- iOS başlatma, önizleme bağlantısı ve kapatma için [T3 Code](https://github.com/pingdotgg/t3code/blob/6de65bc95a3fbf3c2d0cb762ab6ea70e74bb3e6d/apps/server/src/device/DeviceHubOperations.ts) akışı ve Expo Device Hub 0.26.1 kullanılır. GpCode istekleri yerel bir yardımcı işlemde çalıştırır. Expo’nun yerel görüntü modülü ARM64 içindir. Intel Mac’te ve bu modül çalışmadığında ekran görüntüsünü Xcode sağlar.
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

Özel veri yolu için GPCODE_DATA ayarlanabilir.

## 0.4 · Kalıcı sohbetler

Bir proje seçildiğinde sohbetler hesaptan bağımsız olarak proje klasörüne göre tutulur. Hesap ve model değiştirirken sohbet, editör, taslak ve terminal aynı kalır. Çalışan yanıtı veya sıradaki görevleri önce tamamlayın. Oturum ve araç izinleri hesaplar arasında taşınmaz.

Proje sohbetleri uygulama verileri altındaki `projects/project-*/chats.json` dosyalarında düz metin olarak saklanır. Hesap silmek ortak geçmişi silmez. Önceki sürümdeki ilk açık hesabın geçmişi proje ilk kez açıldığında içe alınır. Diğer hesapların önceki arşivleri kendi dizinlerinde kalır. Klasör seçmeden açılan sohbetler ayrı bir ortak alanda saklanır.

## Telefon ve uzaktan erişim

1. Güncel Codex CLI ile oturum açın. Mac ve telefonu aynı güvenilir özel IPv4 ağına veya birbirine erişebilen bir VPN'e bağlayın. İnternet üzerinden erişim için örneğin her iki cihazda Tailscale kullanabilirsiniz. Mac açık kalmalıdır.
2. Mac’te **Telefon** menüsünde yerel IP veya VPN IP’sini seçin. Düzenleme ve cihaz izinlerini kapatın. **QR kodu oluştur** düğmesine basın. Yalnızca seçilen IP üzerinde rastgele bir HTTPS portu açılır. QR bağlantısını paylaşmayın.
3. Telefon kamerasından iki dakika içinde QR kodunu açın. Varsayılan olarak her bağlantıda yeni bir yerel TLS sertifikası üretilir. Uyarı çıkarsa SHA-256 parmak izini Mac ile karşılaştırın. Doğrulayamıyorsanız devam etmeyin. Güvenilir özel sertifika kullanmak için Mac'te GPCODE_TLS_CERT ve GPCODE_TLS_KEY ortam değişkenlerine PEM dosyalarının yollarını verin. Sertifika seçili IP'yi kapsamalıdır.
4. Mac’te istemci IP’sini kontrol edip onaylayın. Tek kullanımlık kod bir tarayıcı oturumu açar. Mobil web istemcisinden sohbet değiştirebilir, model ve kota bilgilerini görebilir, mesaj gönderebilir veya çalışan yanıtı durdurabilirsiniz. Tarayıcı sekmesini kapatırsanız yeniden eşleştirin. Yerel iOS veya Android uygulaması gerekmez.
5. **Telefon bağlı → Bağlantıyı kes** ile erişimi iptal edin. Oturum en fazla bir saat sürer. Profil veya proje değişimi ve uygulamanın kapatılması da bağlantıyı keser.

Eşlenen istemci seçili profilin aktif projesindeki bütün sohbetleri okuyabilir. Codex'e gönderilen mesajlarla okunabilir dosyalara erişilebilir. Yalnızca kendi telefonunuzu eşleyin. Uzak istemciye doğrudan terminal, Git, yazma izni veya cihaz kumandası sunulmaz. İnternete port yönlendirmeyin.

## Codex ile emülatör kontrolü

**Cihaz** panelinde açık bir test cihazı seçin. **Codex’e cihaz izni ver** ile bir yanıt boyunca erişimi onaylayın. Örneğin “Ekranı incele, Ayarlar sekmesine dokun ve sonucu kontrol et” yazın. Tek yanıt birden çok araç çağrısı içerebilir. Ekran görüntüleri OpenAI’a gönderilebilir. Gerçek kullanıcı verisi içeren cihaz kullanmayın. İzni panelden geri alabilirsiniz. İzin, yanıt bittiğinde ya da sohbet veya profil değişince kapanır.

- Android Emulator için adb ile ekran, dokunma, kaydırma, ana ekran, geri ve son uygulamalar desteklenir.
- iOS Simulator için Xcode ile ekran ve tema değişimi desteklenir. Dokunma ve kaydırma için paketlenmiş agent-device kullanılır. iOS koordinatları point cinsindendir.
- Codex’in deneysel dinamik araç desteği kullanılır. Eski CLI sürümlerini güncelleyin. Bu izin yalnızca GpCode cihaz aracını sınırlar. Kullanıcı terminali ve Codex’in kabuk araçları kendi işletim sistemi izinleriyle çalışır.

## GpCode 0.5 · GPT çalışma araçları

### Hesap seçimi ve sohbet aktarımı

**Hesaplar ve kotalar** ile profil ve model listesini görebilirsiniz. Model seçildiğinde, o modeli sunan ve meşgul olmayan profillerin bildirilmiş kota pencereleri karşılaştırılır. Her hesabın en düşük kalan yüzdesi puan olarak kullanılır. Altı dakikadan eski, süre aşımına uğramış, sıfır veya eksik kota öneriye girmez. Hesap düzeyindeki bu tahmin modele özel kullanım garantisi vermez. Otomatik hesap değişimi yapılmaz.


### Görevler

- **Plan** ile Codex’in salt okunur planlama moduna geçin. Sorular sohbet alanında, adımlar Görevler panelinde görünür. Uygulamak için plan modunu kapatın ve gerekirse yazma iznini tekrar açın.
- **Sıraya al** metin görevlerini sırayla çalıştırır. Boşta ise ilk görev hemen başlar. Hata veya durdurma kalan kuyruğu duraklatır. Görevler panelinde sırayı duraklatabilir, devam ettirebilir ve bekleyenleri çıkarabilirsiniz. Kuyruk ve paralel oturumlar uygulama kapandığında silinir.
- **Paralel GPT ajanları** bölümüne satır başına bir görev yazın. En fazla dört bağımsız, salt okunur Codex oturumu aynı hesabı, modeli ve proje klasörünü kullanır. Her biri kota tüketebilir. Sonucu ana sohbet taslağına ekleyebilirsiniz.
- Eşlenen mobil tarayıcı plan ve kuyruk kontrollerine, adımlara ve paralel ajan sonuçlarına erişebilir. Plan soruları Mac üzerinde yanıtlanır.

### Kod ve önizleme

- Dosyalar panelinde bir metin dosyası açın. Ace editörü sözdizimi renklendirme, arama, çoklu imleç ve geri alma sağlar. Değişiklikleri ⌘S ile kaydedin. Kaydedilmemiş editör metinleri yalnızca bellekte kalır. Dosya dışarıdan değiştiğinde kayıt reddedilir.
- **Satırları incele** ile Git takibindeki normal UTF-8 dosyalarda çalışma kopyasını Git indeksine göre inceleyin. Satır değiştirmek için silinen ve eklenen satırları birlikte seçin. **Seçimi hazırla** yalnızca seçilen değişiklikleri indekse ekler. **Seçimi geri al** onayla seçili değişiklikleri çalışma kopyasından kaldırır. Dosya boyutu sınırı 512 KB. Git paneli son 100 commit ve dal karşılaştırmasını destekler.
- Terminalde **Böl** ikinci bir kabuk açar. Web panelinde HTTP veya HTTPS adresi açabilir, sayfada arayabilir, DevTools kullanabilir ve önizleme görüntüsünü mesaja ekleyebilirsiniz. Tarayıcı profilleri hesaplar arasında ayrılır.
- Cihaz panelinde ADB ile yetkilendirilmiş fiziksel Android cihazlar onaydan sonra görüntülenebilir. Yalnızca kendi test cihazlarınızı kullanın. iOS dokunma ve kaydırma için doğru ekran ölçeği gerekir.
- **Dikte** ve güncelleme ayarları sol kenar çubuğundadır. Görünüm menüsünden üç tema ve yazı boyutu seçebilirsiniz.

## GpCode 0.6 · Sesli dikte

Mac’te Xcode ile derlenen sürüm, Apple Speech ve AVFoundation kullanır. **Görünüm, dikte ve güncelleme** menüsünde varsayılan dil Türkçedir. Codex sohbetinde **Dikte** düğmesine basın. İlk kullanımda Mikrofon ve Konuşma Tanıma izinlerini verin. Canlı metni kontrol edip **Durdur** ile taslağa ekleyin. Esc veya **İptal** ile vazgeçebilirsiniz. Kayıt 55 saniyeyle sınırlıdır. Profil veya sohbet değişince kayıt iptal edilir.

Varsayılan ayar yalnızca cihaz üzerinde tanımaya izin verir. Dil ve macOS sürümüne bağlı olarak cihazda tanıma bulunmayabilir. İsterseniz ayarlardan Apple sunucularının kullanılmasına izin verebilirsiniz. Bu izin her açılışta kapalı başlar. GpCode ses dosyası kaydetmez. Dikte metni siz göndermeden GPT’ye iletilmez. Swift yardımcısı bulunmayan geliştirme paketlerinde macOS sistem diktesi kullanılır. Bu durumda Apple’ın sistem dikte ayarları geçerlidir.

## İmzalama ve otomatik güncellemeler

[Mac’te imzalama ve ilk yayını hazırlama](../platforms/macos/README.md) kılavuzunu takip edin. İlk imzalı sürümü GitHub Releases’tan indirip Uygulamalar klasörüne taşıyın. Daha önceki imzasız sürümler otomatik geçiş yapamaz.

GpCode açılışta ve altı saatte bir GitHub Releases üzerinden yeni kararlı sürüm arar. Elle denetim de yapılabilir. 1.0.0 ve sonrasında kurulu uygulamadan yerel bir ZIP önbelleği oluşturulur. Güncelleyici değişen blokları indirmeyi dener. Bunun için ek disk alanı gerekir. Parçalı indirme başarısız olursa tam ZIP indirilir. İlk kurulum ve 0.9.0’dan geçiş tam paketi gerektirir. İndirme tamamlandığında yeniden başlatmayı erteleyebilirsiniz. Açık görevleri bitirip düzenlemeleri kaydedin. **Yeniden başlat ve güncelle** düğmesiyle kurulumu tamamlayın.

## Kaynaktan çalıştırma

Mac’te Node.js 24 ve Xcode ile `npm ci` ve `npm start` çalıştır. İlk çalıştırmada doğru mimari için Codex indirilir ve SHA-512 özeti doğrulanır. `npm test` testleri, `npm run mac` imzasız paketleri hazırlar.
