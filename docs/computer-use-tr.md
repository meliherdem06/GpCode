# GpCode’da masaüstü kontrolü

## Codex ve Claude nasıl çalışıyor?

[OpenAI’nin Codex tanıtımı](https://openai.com/index/codex-for-almost-everything/) Mac’te birden fazla ajanın kendi imleçleriyle arka planda çalışabildiğini gösteriyor. [Computer Use kılavuzu](https://developers.openai.com/codex/app/computer-use/) ekran kaydı ve erişilebilirlik izinlerinden ayrı olarak uygulama onayını anlatıyor. Kullanıcı izin verdiği uygulamaları yönetebiliyor. Sistem izin pencerelerini onaylama gibi işlemler kapsam dışında kalıyor.

[Claude Cowork kılavuzuna](https://support.claude.com/en/articles/14128542-let-claude-use-your-computer-in-cowork) göre macOS 15 ve üzerinde varsayılan mod arka planda çalışıyor. Tam kontrol ayrıca seçilebiliyor. Claude uygulama bazında izin istiyor. Tam kontrolde Esc, arka planda Durdur kullanılıyor. Claude izinleri iki saat kullanılmadığında veya en geç 24 saatte sona eriyor. Hassas uygulamalarda ek sınırlar var.

## GpCode’daki akış

1. GpCode’un normal Codex veya Claude Code sohbetinde “Claude penceresini bul, açık konuşmanın son yanıtını özetle” gibi bir istek ver. İlk ekran veya liste isteğinde çıkan soruyu onayla. Manuel başlatmak için Bilgisayar Kullanımı → Masaüstünü aç seçeneğini kullan.
2. Ana ekran modu seçili model sağlayıcısına ekranda görünen her şeyi gönderebilir. Önceden özel içerikleri kapat. Masaüstü erişimini aynı yerel araç bağlantısını kullanan GpCode ajanları paylaşır. Bir pencereyle sınırlandırmak için Pencere paylaş seçeneği de var.
3. Ajan list_windows ile ana ekrandaki uygulamaları bulur. Liste pencere başlıklarını içermez. view_window uygulama için onay alır ve arkada kalan pencereyi ayrı çeker. Aynı işlemdeki başka bir pencere için tekrar onay istenmez. focus_window pencereyi öne alabilir. Görünen ana ekrandaki denetimler masaüstü onayı kapsamındadır.
4. Renkli çerçeve masaüstü erişiminin açık olduğunu gösterir. Üst şeritte işlem adı, hedef koordinatında hareketli işaretçi ve halka görünür. İşaretçi fiziksel fareyi taşımaz. Bu efektler GpCode için tasarlandı. İşlem bitse de erişim Durdur’a kadar açık kalabilir.
5. Durdur veya ⌘⇧Esc erişimi keser. Kilitleme, uyku, ekran düzeninin değişmesi ve uygulamayı kapatma da erişimi bitirir. Tekrar başlatmak için menüyü kullan.

## Sınırlar

Apple Silicon ve macOS 14+ için hazırlanmıştır. Ana ekrandaki aktif masaüstü hedeflenir. Küçültülmüş pencereler veya başka Space’teki uygulamalar görünmeyebilir. Aynı anda tek işlem yürütülür. Tıklama, metin ekleme, alan doldurma ve kaydırma macOS erişilebilirlik desteğine bağlıdır. Bazı özel çizilmiş web arayüzlerinde önce pencereyi öne almak gerekebilir. Her eylemden sonra yeni görüntü gerekir. Genel klavye kısayolları ve sürükle bırak yoktur. Codex ve Claude’un bağımsız oturumları, uygulama sınıflandırmaları ve tüm güvenlik katmanları burada aynen uygulanmış değildir.
