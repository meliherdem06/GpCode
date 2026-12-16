# Masaüstü güncellemesi

Başlangıç noktası c4711ba. Geliştirme dalı feature/desktop-experience. Otomatik yayın yok.

## İzinler

[Claude Code](https://code.claude.com/docs/en/computer-use) ve [Codex](https://developers.openai.com/codex/app/computer-use/) sistem izinlerini uygulama paylaşımından ayrı tutuyor. GpCode tek pencere ve ana ekran modlarını ayrı tutar. Masaüstü modunda list_windows uygulama adlarını döndürür. view_window ve focus_window için uygulama oturumu bazında onay alınır. Paylaşımı durdurmak tüm hedefleri ve onayları siler. Apple’ın [ekran kaydı](https://developer.apple.com/documentation/coregraphics/cgrequestscreencaptureaccess()) ve [erişilebilirlik](https://developer.apple.com/documentation/applicationservices/1459186-axisprocesstrustedwithoptions) izinlerini kullanıcı verir. [Electron](https://www.electronjs.org/docs/latest/api/system-preferences) üzerinden izin durumunu denetle. macOS yeniden başlatma isteyebilir.

İlk incelemede pencere listesinin platform değişkenini gölgelediği ve tarayıcı ayarlarının yalnızca üst projenin masaüstü köprüsünü tanıdığı görüldü.

## Uygulama ve doğrulama

- Apple Silicon ve macOS 14+ üzerinde Bilgisayar Kullanımı → Pencere paylaş yolunu açın. Erişilebilirlik ve Ekran Kaydı izinleri ayrı denetlenir. Paylaşım onayından sonra hedef pencereyi öne getirin. Pencereyi kapatmak, taşımak veya yeniden boyutlandırmak eski kareyi geçersiz kılar. Menüden paylaşımı durdurun. Metin girişi odaklanan, güvenli olmayan erişilebilir alanlara yöneliktir. Sistem genelinde tuş gönderilmez.
- GpCode’un masaüstü bağlantısını tarayıcı ayarlarında tanıyın. Anlık görüntüler sayfasından sistemin etkileşimli alan seçicisini kullanın. İsteğe bağlı kısayol sadece GpCode odaktayken çalışır. Seçilen görüntüyü sohbete yapıştırmak ayrı bir kullanıcı işlemidir.
- Projeye göre gruplama, kenar çubuğunu henüz özelleştirmemiş profillerde varsayılandır. Önceden kaydedilen tercih korunur. Kullanım düğmesi mevcut limit bileşenini açar. Tüm limitleri görüntüle bağlantısı tam sayfaya gider.
- Türkçe katalog, sabitlenmiş istemcinin ileti kimliklerine bağlıdır. Taslaklar yerel [OPUS-MT](https://huggingface.co/Helsinki-NLP/opus-mt-tc-big-en-tr) çevirileriyle genişletildi. Sık kullanılan mesajlar, izinler, uyarılar ve ayarlar elle gözden geçirildi. Uygulamada çeviri servisi veya model çalışmaz. Kullanıcı içeriği ve günlükler çevrilmez. Yeni bir üst sürüme geçerken yer tutucuları yeniden denetleyin.
- Yerel test için Node 24 ile `npm test` çalıştırın. Hazırlanmış Linux çalışma alanı paketinde `CHROMIUM=/usr/bin/chromium node scripts/check-workspace.cjs /path/to/workbench` komutu çevrimdışı katalog yapısını, profilin yeniden açılmasını ve Türkçe limit geçişini sınar. Testte işletim sistemi seçicisinin yerine bir test işlevi kullanılır.
- Mac derlemesinde geçici bir test penceresi kullanılır. Yetkiler yoksa test bunu bildirir. Test erişim izni vermez ve sistem genelinde giriş üretmez.

## 1.1.6 sonrası geliştirme dalı

- Apple Silicon’da Bilgisayar Kullanımı → İzin kontrol listesi üzerinden her iki izni ayrı ayrı isteyin. GpCode ekran erişimini doğrudan [CGRequestScreenCaptureAccess](https://developer.apple.com/documentation/coregraphics/cgrequestscreencaptureaccess()) ile ister. Bu adımda ekran görüntüsü alınmaz, sistem sesi kaydedilmez. İlk istek reddedildiyse Ayarları aç düğmesi ilgili gizlilik sayfasına götürür.
- Sistem Ayarları’ndan dönünce işaretler yenilenir. Gerekirse GpCode’u yeniden açın. İzin verilmiş olması paylaşımı başlatmaz. Pencere seçimi ve onay gerekir. İzni sonradan kaldırıp geri dönerek paylaşımın durduğunu da denetleyin.
- Yeni profiller sistem dilini kullanır. Daha önce İngilizce olarak kaydedilen tercih için Settings → General → Language → System default seçin. Sistem dili sırası açılışta okunur.
- Sol paneldeki proje sayacı gerçek proje sayısını gösterir. Sabitlenmiş sohbetler tek satırda gösterilir. Kullanım penceresinin üst sınırı 280 × 270 pikseldir, tüm limitlere bağlantı korunur.

## Eklentiler

Sol panelden **Eklentiler**’i açın. **Codex** veya **Claude Code** sekmesini seçip eklentiyi arayın. **Kur** düğmesinden sonra kaynak ve hedef profili kontrol ederek onay verin. **Kurulu** filtresiyle yüklediklerinizi bulup kaldırabilirsiniz. **MCP sunucuları** düğmesi mevcut sunucu ayarlarına gider.

- GpCode, paketli Codex ile kendi `shared-codex` profilini kullanır. Katalog sağlayıcı başlatıldıktan sonra hazır olur. Yalnızca Codex’in oturum ve kurulum politikasına uygun gösterdiği eklentiler listelenir. Özel bir Codex ana dizini kullanan profillere ayrıca kopyalanmaz.
- Claude Code sekmesi yerel Claude Code komut satırı aracını gerektirir. Resmî katalog kayıtlı değilse **Resmî Claude kataloğunu ekle** ile bağlayın. Topluluk dizini sürüme göre değişebilir. Kullanıcı kapsamı aynı bilgisayardaki diğer Claude Code oturumları için de geçerlidir. Kaldırırken kalıcı eklenti verileri korunur.
- Eklentiler kod çalıştırabilir. Kaynağa güvenmiyorsanız kurulumu iptal edin. GpCode kurulumu sağlayıcının kendi listesinde yeniden denetler. Harici hizmetlere erişim için ayrı oturum açmak gerekebilir. Eklenti mevcut sohbetinizde görünmezse yeni sohbet açın veya uygulamayı yeniden başlatın.
- Kataloglar sağlayıcının komut satırı aracından okunur. **Yenile** güncel listeyi tekrar okur. Eklenti paketleri GpCode yükleyicisine dahil edilmez.

Kaynaklar [OpenAI eklentileri](https://github.com/openai/plugins), [Claude Code eklentileri](https://github.com/anthropics/claude-plugins-official) ve [Claude Code eklenti yönetimi](https://code.claude.com/docs/en/discover-plugins).

## Beta testi

Ayarlar → Hakkında → Beta testi sekmesindeki anahtar ilk kurulumda kapalıdır. Atölye’de aynı seçenek ayarlar altındadır. Etkinleştirilince hemen, uygulama açıldığında ve altı saatte bir GitHub’daki son 30 yayın kontrol edilir. Yalnızca yayımlanmış, taslak olmayan ve v1.1.8-beta.12 biçiminde etiketlenmiş ön sürümler değerlendirilir. Normal Git değişiklikleri ve test arşivleri bu kanala dahil değildir. Anahtarı kapatmak indirmeyi iptal eder ve kararlı güncelleme denetimini yeniden başlatır. Yüklü uygulamayı geriye döndürmez.

Mac yayın iş akışında main dalında elle çalıştırırken beta seçilirse imzalı ve noter onaylı DMG dosyaları ayrı bir GitHub ön sürümüne yüklenir. Etiket, package.json sürümü ve iş akışının çalıştırma numarasıyla oluşturulur. Latest değişmez. Test için kullanılan yerel ad hoc derlemeler yayın paketi değildir.

İndirilenler klasöründe dosya boyutu ve GitHub SHA-256 özeti denetlenir. Mac üzerinde Developer ID ekip kimliği ve Gatekeeper onayı da gerekir. Mevcut dosyanın üzerine yazılmaz. Kurulum kullanıcıya aittir. Windows x64 için aynı etiketteki GpCode-Windows-1.1.8-x64.exe biçiminde ayrı yüklenmiş paket gerekir. Microsoft Store kurulumları kendi güncelleme yolunu korur.
