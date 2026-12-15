# GpCode macOS yayını

## GitHub üzerinden otomatik yayın

Bir kez, imzalama sertifikasının bulunduğu Mac’te Anahtar Zinciri Erişimi → Sertifikalarım bölümünden önceki sürümde kullandığın **Developer ID Application** kimliğini özel anahtarıyla birlikte parolalı bir `.p12` dosyasına aktar. Dosyayı proje klasörünün dışında tut. Apple hesabında bir uygulamaya özgü parola oluştur. GitHub CLI’da depo yöneticisi olarak oturum açıp güncel proje klasöründe çalıştır.

```sh
bash platforms/macos/setup-release.sh
```

Betik, sertifikayı, parolasını, Apple hesabı e-postasını, Team ID’yi ve uygulamaya özgü parolayı GitHub’ın yalnızca main dalına açık `mac-release` ortamına şifreli sırlar olarak kaydeder ve ilk yayını başlatır. Bu dalda çalışan iş akışları imzalama yetkisini kullanabildiği için main dalına yazma erişimini güvendiğin kişilerle sınırla.

Sonraki sürümlerde `npm version patch --no-git-tag-version` ile sürümü yükseltip package.json ve package-lock.json değişikliklerini main dalına gönder. GitHub otomatik olarak testleri, derlemeyi, imzalamayı, Apple noter onayını ve yayını çalıştırır. Geçici anahtar zinciri iş sonunda silinir. Sertifika veya parola yenilendiğinde kurulumu tekrarla.

Yayını izlemek veya henüz etiketlenmemiş sürümü tekrar başlatmak için [GitHub Actions → Publish GpCode for macOS](https://github.com/meliherdem06/GpCode/actions/workflows/release-mac.yml) sayfasında **Run workflow → main** seç.

## Yerel yayın

Önceden imza ve noter hesabını kurduysan temiz ve güncel main dalında `npm ci && npm run ship:mac` çalıştır. Bu komut iki mimariyi test, paketleme, imza ve noter kontrollerinden sonra GitHub Releases üzerinde herkese açık olarak yayımlar.

Bu akış GitHub üzerinden Mac App Store dışında dağıtım içindir. Apple Developer Program üyeliğinin etkin olması, Developer ID Application sertifikası ve onunla eşleşen özel anahtarın Mac’teki Anahtar Zinciri’nde bulunması gerekir. Ücretsiz Personal Team veya yalnızca Apple Development sertifikası yeterli olmaz.

## 1. Bir defalık hazırlık

- Güncel Xcode’u kurup bir kez aç. Gerekirse Xcode → Settings → Locations altında Command Line Tools için kurulu Xcode’u seç. Node.js 24 ve GitHub CLI kullan.
- Xcode → Settings → Accounts veya Apple Accounts içinde Apple hesabını ekle. Takımını seçip Manage Certificates → + → **Developer ID Application** yolunu kullan. Önceden geçerli bir sertifikan ve özel anahtarın varsa yenisini oluşturman gerekmez. Seçenek görünmüyorsa [Apple’ın Developer ID kılavuzunu](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/) takip et. Kurumsal üyelikte Account Holder yetkisi gerekebilir.
- Terminalde sertifikayı kontrol et.

```sh
security find-identity -v -p codesigning
```

Tek bir geçerli Developer ID Application varsa otomatik seçilir. Birden fazlaysa çıktıda ilgili satırın başındaki 40 karakterlik SHA-1 değerini `export GPCODE_IDENTITY="..." ` ile belirt.

## 2. Apple noter hesabını Anahtar Zinciri’ne kaydet

[Apple hesabında](https://account.apple.com/) Giriş Yapma ve Güvenlik → Uygulamaya Özgü Parolalar bölümünde GpCode için bir parola oluştur. [Üyelik sayfasından](https://developer.apple.com/account/) Team ID değerini bul. Aşağıdaki komutu Mac’inde çalıştır.

```sh
xcrun notarytool store-credentials "GpCode"
```

İstenirse App Store Connect API anahtar yolunu boş bırakıp Return ile Apple ID akışına geç. Apple hesabının e-postasını, Team ID’yi ve uygulamaya özgü parolayı etkileşimli istemlerde gir. Normal Apple parolanı kullanma. Özel anahtarı, .p12 dosyasını ve parolayı repoya veya sohbete yükleme. Farklı bir Anahtar Zinciri kayıt adı kullanıyorsan `GPCODE_NOTARY_PROFILE` ayarla.

## 3. Derle ve imzala

```sh
git clone https://github.com/meliherdem06/GpCode.git
cd GpCode
npm ci
npm run release:mac
```

Mevcut bir kopyada proje klasöründe `git pull --ff-only` ile başla. Betik temiz bir Git çalışma dizini bekler. Testleri çalıştırır, Swift dikte yardımcısını ve uygulamayı her iki mimari için derler, Developer ID ile Hardened Runtime imzası atar ve iki mimarinin imza ve noter işlemlerini paralel yürütür. Betik her mimari için imzalı DMG’yi Apple’a gönderir. Apple hem DMG hem içindeki uygulama için bilet üretir. Betik biletleri doğrular, Gatekeeper denetimini yapar ve güncelleme ZIP’ini bilet eklenmiş uygulamadan oluşturur. [Apple noter süreci](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)

Çıktılar `dist/release-<sürüm>/` altındadır. Mac’ine uygun DMG’yi açıp GpCode.app dosyasını Uygulamalar’a taşı. Dikte ve terminali bu kopyada dene. İmzalı paketin içeriğini sonradan değiştirme.

## 4. GitHub’da yayımla

```sh
gh auth login
npm run publish:mac
```

GitHub CLI oturumun açıksa ilk komutu atla. Yayın komutu **herkese açık** bir GitHub Release oluşturur. Her mimari için imzalı ve noter onaylı DMG, ZIP, blok haritası ve güncelleme dosyalarıyla birlikte SHA256SUMS dosyasını ekler. Mevcut etiketin üzerine yazmaz. Yerel yayın komutu sertifika ve özel anahtarları Mac’te tutar. Apple imzasında geliştiricinin veya kuruluşun sertifikadaki adı görünür.

## 5. Sonraki sürümler

Önce kod değişikliklerini kaydet. Her yayın için sürüm numarasını artırıp ana dala gönder. Aşağıdaki örnek yama sürümü oluşturur.

```sh
npm version patch --no-git-tag-version
git add package.json package-lock.json
git commit -m "Bump macOS release version"
git push origin main
npm run release:mac
npm run publish:mac
```

Aynı uygulama kimliğini ve imzalama takımını koru. İlk paketi kurduktan sonra ikinci sürümü yayımlayıp eski kopyada **Güncelleme denetle** ile işlemi uçtan uca doğrulayabilirsin. ZIP ve JSON adları betik tarafından belirlendiği için GitHub üzerinde yeniden adlandırma.

[Apple noter onayı](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) · [Electron autoUpdater](https://www.electronjs.org/docs/latest/api/auto-updater) · [Squirrel.Mac](https://github.com/Squirrel/Squirrel.Mac)
