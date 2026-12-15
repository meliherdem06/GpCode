# GpCode geliştirme

Tek Git deposu, tek npm kilit dosyası ve tek sürüm numarası kullanılır. Komutları Node.js 24 ile deponun kökünde çalıştırın.

| Komut | İşlev |
| --- | --- |
| `npm ci` | Çalışma alanlarının bağımlılıklarını kurar |
| `npm start` | Platforma uygun uygulamayı derleyip açar |
| `npm run test:unit` | Kota, hesap yönlendirme, model, marka ve platform kurallarını sınar |
| `npm run test:integration` | CLI, Git, hesap geçişi, gerçek terminal, yerel sunucu, güncelleme ve paket yollarını sınar |
| `npm test` | İki grubu da çalıştırır |
| `npm run win:dir` | Windows uygulamasını kurulum paketi oluşturmadan hazırlar |
| `npm run win` | Windows x64 için tek tıkla kurulan EXE ve güncelleme dosyalarını üretir |
| `npm run mac` | Apple Silicon ve Intel uygulamalarını hazırlar |

## Kodun yeri

- `apps/desktop` Electron başlangıcı, menüler, ön yükleme betikleri ve Atölye arayüzünü içerir. `apps/cli` terminalden başlatılır.
- `packages/core` ortak proje geçmişini, hesapları, kota ve model seçimlerini, terminali ve kod incelemesini yönetir.
- `packages/workbench` yerel sunucuyu ve her iki platforma uygulanan istemci değişikliklerini içerir. Sabitlenmiş T3 Code sürümünü güncellerken iki platformun arşivlerini, özetlerini ve istemci testlerini birlikte doğrulayın.
- `platforms/macos` Swift yardımcılarını ve Apple imzalama adımlarını içerir. [Dağıtım kılavuzu](../platforms/macos/README.md)
- `platforms/windows` NSIS kurulumunu, Windows UI Automation, PowerShell ve yerel konuşma yardımcılarını içerir.

## Windows

Derleme için Windows x64, Git, Node.js 24, PowerShell, .NET Framework 4.8, tar, curl ve testlerde 7-Zip gerekir. İlk derleme, doğrulama özetleri sabitlenmiş T3 Code, Node.js, MinGit ve Codex paketlerini indirir. Kullanıcıya dağıtılan EXE bunları içerir. Android cihazları için ayrıca Android SDK gerekir.

Kurulum çıktısı `dist/windows` içindedir. Kurulum kimliği `com.gpcode.windows` ve profil dizini `%APPDATA%\GpCode` korunur. Eski sürüm ayrı depodaki güncelleme akışını kullandığı için geçişte yeni EXE’yi bir kez elle çalıştırın. Yeni kurulum güncellemeleri GpCode deposundan alır.

Pencere paylaşımı kullanıcının seçtiği pencereye bağlıdır. Ekran görüntüsü ve erişilebilirlik işlemleri için pencere ön planda olmalıdır. Desteklenmeyen denetimler ve parola alanları için işlem reddedilir.

## Doğrulama

GitHub Actions Windows’ta kurulumdan sonra paket içindeki sunucuyu ve yerel araçları, macOS’ta uygulama imzasını, DMG içeriğini ve sağ panelde iPhone görüntüsünü kontrol eder. Test için kişisel hesap veya API anahtarı gerekmez. Canlı sağlayıcı girişlerini ve gerçek mikrofon kullanımını ayrıca deneyin.

## Windows sürümünü ekleme

Mac paketleri yayınlandıktan sonra GitHub Actions içinde **Windows x64 → Run workflow** seçin. Ana dalda `publish` seçeneği etkinleştirilirse testlerden geçen Windows kurulumu, güncelleme dosyaları ve kaynak commit bilgisi aynı sürüme eklenir. Mevcut dosyaların üzerine yazılmaz.
