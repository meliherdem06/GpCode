# GpCode’u Microsoft Store için paketleme

Windows x64 için iki bağımsız dağıtım var. GitHub Releases sürümü NSIS kullanır. Store sürümü aynı masaüstü uygulamasını MSIX içinde çalıştırır ve güncellemeleri Microsoft Store üzerinden alır.

## Paket oluşturma

1. Partner Center’da MSIX ürününün **Ürün kimliği** sayfasını açın. EXE/MSI başvurusundaki URL alanı MSIX kabul etmez. Ayrılmış görünen adın GpCode olduğunu doğrulayın.
2. [Microsoft Store MSIX](https://github.com/meliherdem06/GpCode/actions/workflows/store.yml) sayfasında **Run workflow** seçin. Aşağıdaki değerleri aynen kopyalayın. Bu alanlar paket içinde yayımlanır. Parola veya imzalama anahtarı girmeyin.
3. Başarılı çalışmanın **GpCode-MSIX-x64** arşivini indirin. İçindeki `GpCode-Store-…-x64.msix` dosyasını Partner Center’ın **Paketler** bölümüne yükleyin. ZIP dosyasını yüklemeyin.
4. Önizleme ve sertifikasyon bilgilerini kontrol edin. Bu iş akışı başvuruyu Microsoft’a göndermez.

| Partner Center | İş akışı alanı | İsteğe bağlı GitHub Actions değişkeni |
| --- | --- | --- |
| Package/Identity/Name | name | GPCODE_STORE_NAME |
| Package/Identity/Publisher | publisher | GPCODE_STORE_PUBLISHER |
| Package/Properties/PublisherDisplayName | display | GPCODE_STORE_DISPLAY |

Üç depo değişkeni de tanımlıysa sürüm değişikliklerinde Store paketi otomatik hazırlanır. Hiçbiri tanımlı değilse otomatik derleme yalnızca **TEST-ONLY** paketi üretir. Bu dosyayı mağazaya göndermeyin. MSIX sürümü package.json sürümüne son bileşen olarak 0 ekler. Her yeni mağaza güncellemesinde sürümü artırın.

## Windows’ta yerel derleme

Windows x64, Node.js 24, Windows SDK ve [Windows derleme araçlarını](development.md) kullanın. Üç ortam değişkenini yukarıdaki tabloya göre tanımlayın.

```powershell
npm ci
npm test
npm run win:dir
node platforms/windows/check.cjs
./platforms/windows/store/pack.ps1
```

Kimlik olmadan denemek için son komuta `-TestPackage` ekleyin. MakeAppx paketi doğrular. Mağaza için üretilen imzasız MSIX dosyasını Windows’a doğrudan kurmak için ayrıca test imzası gerekir. Microsoft sertifikasyon sonrasında dağıtım paketini imzalar.

## Başvuru için metin önerileri

**Kategori** Developer tools

**Gizlilik** https://melih.io/gpcode/privacy/

**Destek** https://github.com/meliherdem06/GpCode/issues

### Türkçe

GpCode, yapay zekâ destekli kodlama araçlarını, terminali ve Git değişikliklerini tek pencerede toplar. Bir proje klasörü açın, kodlama asistanınızdan bir değişiklik isteyin ve dosyalar arasındaki farkları inceleyin. Ayarlar üzerinden Türkçe ve İngilizce arasında geçiş yapabilirsiniz.

Yapay zekâ özellikleri için internet bağlantısı ve desteklenen bir sağlayıcı hesabı gerekir. Sağlayıcı ücretleri ve kullanım sınırları geçerli olabilir. İstemleriniz ve seçilen proje içeriği sağlayıcıya gönderilebilir. Tam erişim modunda asistan dosyaları değiştirebilir ve ayrıca onay almadan komut çalıştırabilir. Yalnızca güvendiğiniz projeleri açın.

### English

GpCode brings AI coding assistants, a terminal and Git changes into one window. Open a project folder, ask an assistant to make a change and review the diff. Switch between English and Turkish in Settings.

AI features require an internet connection and a supported provider account. Provider fees and usage limits may apply. Prompts and relevant project content may be sent to your provider. In Full access mode, agents can edit files and run commands without additional confirmation. Only open trusted projects.

### Restricted capability justification for runFullTrust

GpCode is an Electron desktop development tool. It launches a local workspace server, Node.js, Git, PowerShell and coding agents as the current user to read and edit project files, run development commands and display changes. Optional device tools can interact with desktop applications and Android emulators. The desktop processes require full trust to perform these operations.

### Certification notes

Launch GpCode and open a disposable sample project. Open Settings > General > Language, select Türkçe, then use Ayarlar > Genel > Dil to return to English. To test AI features, connect a supported account in Settings > Providers. Review the permissions before starting a thread. Ask the agent to create a README in the sample folder and inspect the resulting changes. Android tools are optional and require an Android SDK and a configured emulator.
