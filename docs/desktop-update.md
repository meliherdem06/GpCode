# Masaüstü güncellemesi
## GpCode 2.0

Görev merkezi, Windows x64 ve Apple Silicon çalışma alanlarında açılır. Intel Mac paketi klasik Atölye arayüzünü korur.

- Projendeki sohbetleri ara, çalışan işleri durdur ve onay bekleyenleri aç.
- Hesaplar ekranında bildirilen kalan limitleri karşılaştır. Uyumlu hesaba geçmek için seçili modelin o hesapta bulunması gerekir.
- Proje hafızasını açtığında kaydettiğin notlar yeni mesajlarla birlikte modele gider. Yerel notlara sır veya parola yazma.
- İki modeli karşılaştır veya aynı görevi üç inceleme ajanına gönder. Sonuçları birleştirmek ek bir istek kullanır.
- Sohbet taşıma son 12 mesajdan en fazla 8.000 karakteri düzenleyip başka modelde devam ettirir. Dosyalar ve eski sohbet yerinde kalır.
- Hata düzeltme için terminalden yakalanan metni kontrol et veya hatayı yapıştır. Düzeltmeyi yeni sohbette başlat.
- Harita, onay verdiğin proje klasöründeki dosyaları ve çözümlenebilen kaynak bağlantılarını açıkken sekiz saniyede bir tarar. Büyük projelerde ilk 1.200 kaynak dosyasıyla sınırlıdır.
- Geri alma için sağlayıcı desteği ve hazır dosya kontrol noktası gerekir. Noktadan sonra yaptığın elle düzenlemeler kaybolabilir.


- GpCode’un masaüstü bağlantısını tarayıcı ayarlarında tanıyın. Anlık görüntüler sayfasından sistemin etkileşimli alan seçicisini kullanın. İsteğe bağlı kısayol sadece GpCode odaktayken çalışır. Seçilen görüntüyü sohbete yapıştırmak ayrı bir kullanıcı işlemidir.
- Projeye göre gruplama, kenar çubuğunu henüz özelleştirmemiş profillerde varsayılandır. Önceden kaydedilen tercih korunur. Kullanım düğmesi mevcut limit bileşenini açar. Tüm limitleri görüntüle bağlantısı tam sayfaya gider.
- Türkçe katalog, sabitlenmiş istemcinin ileti kimliklerine bağlıdır. Taslaklar yerel [OPUS-MT](https://huggingface.co/Helsinki-NLP/opus-mt-tc-big-en-tr) çevirileriyle genişletildi. Sık kullanılan mesajlar, izinler, uyarılar ve ayarlar elle gözden geçirildi. Uygulamada çeviri servisi veya model çalışmaz. Kullanıcı içeriği ve günlükler çevrilmez. Yeni bir üst sürüme geçerken yer tutucuları yeniden denetleyin.
- Yerel test için Node 24 ile `npm test` çalıştırın. Hazırlanmış Linux çalışma alanı paketinde `CHROMIUM=/usr/bin/chromium node scripts/check-workspace.cjs /path/to/workbench` komutu çevrimdışı katalog yapısını, profilin yeniden açılmasını ve Türkçe limit geçişini sınar. Testte işletim sistemi seçicisinin yerine bir test işlevi kullanılır.
- Yeni profiller sistem dilini kullanır. Daha önce İngilizce olarak kaydedilen tercih için Settings → General → Language → System default seçin. Sistem dili sırası açılışta okunur.
- Sol paneldeki proje sayacı gerçek proje sayısını gösterir. Sabitlenmiş sohbetler tek satırda gösterilir. Kullanım penceresinin üst sınırı 280 × 270 pikseldir, tüm limitlere bağlantı korunur.

## Eklentiler

Sol panelden **Eklentiler**’i açın. **Codex** veya **Claude Code** sekmesini seçip eklentiyi arayın. **Kur** düğmesinden sonra kaynak ve hedef profili kontrol ederek onay verin. **Kurulu** filtresiyle yüklediklerinizi bulup kaldırabilirsiniz. **MCP sunucuları** düğmesi mevcut sunucu ayarlarına gider.

- GpCode, paketli Codex ile kendi `shared-codex` profilini kullanır. Katalog sağlayıcı başlatıldıktan sonra hazır olur. Yalnızca Codex’in oturum ve kurulum politikasına uygun gösterdiği eklentiler listelenir. Özel bir Codex ana dizini kullanan profillere ayrıca kopyalanmaz.
- Claude Code sekmesi yerel Claude Code komut satırı aracını gerektirir. Resmî katalog kayıtlı değilse **Resmî Claude kataloğunu ekle** ile bağlayın. Topluluk dizini sürüme göre değişebilir. Kullanıcı kapsamı aynı bilgisayardaki diğer Claude Code oturumları için de geçerlidir. Kaldırırken kalıcı eklenti verileri korunur.
- Eklentiler kod çalıştırabilir. Kaynağa güvenmiyorsanız kurulumu iptal edin. GpCode kurulumu sağlayıcının kendi listesinde yeniden denetler. Harici hizmetlere erişim için ayrı oturum açmak gerekebilir. Eklenti mevcut sohbetinizde görünmezse yeni sohbet açın veya uygulamayı yeniden başlatın.
- Kataloglar sağlayıcının komut satırı aracından okunur. **Yenile** güncel listeyi tekrar okur. Eklenti paketleri GpCode yükleyicisine dahil edilmez.

Kaynaklar [OpenAI eklentileri](https://github.com/openai/plugins), [Claude Code eklentileri](https://github.com/anthropics/claude-plugins-official) ve [Claude Code eklenti yönetimi](https://code.claude.com/docs/en/discover-plugins).

## Ajan ekibi ve soru kartları · geliştirme dalı

**Görev merkezi → Ajan ekibi** ekranında yerel ve temiz bir Git projesinde çalışın. Başlangıç için en az bir commit gerekir. Ekonomik mod geliştirici ve test uzmanını, Dengeli mod bunlara ek olarak yöneticiyi çalıştırır. Tam ekipte yönetici, mimar, geliştirici, tasarımcı, test uzmanı ve denetleyici sırayla görev alır. Aynı soruya bağımsız yanıtlar almak için Karşılaştır sekmesi korunur.

- Her role farklı bir bağlı sağlayıcı ve model atanabilir. Otomatik seçim kalan kotaya ve model adındaki mini, flash, haiku gibi göstergelere bakar. Bu bir fiyat garantisi vermez.
- İstek sınırı, ekibin başlattığı sohbetleri sayar. Tek bir sohbet sağlayıcıda birden fazla işlem üretebilir. Dolar sınırı, girdiğiniz tahmini istek fiyatıyla hesaplanır. Gerçek faturayı sınırlamaz. Bütçeyi 0 bırakmak parasal sınırı kapatır.
- Ajanlar görev metnini, etkin proje notlarını ve son 10 raporun ilk 2.200 karakterini paylaşır. İki soru turu ve en çok iki otomatik düzeltme turu vardır. Test veya inceleme başarısızsa geliştiriciye geri dönülür ve test tekrarlanır. Sonuç doğrulanamazsa ekip bekler.
- Duraklat sıradaki isteği bekletir. Durdur aktif isteğe kesme komutu gönderir. Uygulama yeniden açıldığında veya proje değiştirildiğinde aynı projeye dönüp Devam et düğmesine basın. Bekleyen izinler için ilgili sohbeti açın.
- Her adım son aktarılan sürümden ayrı bir Git çalışma klasörü açar. Yalnızca geliştirici ve tasarımcının proje içindeki değişiklikleri sonraki adıma aktarılır. Bu klasörler güvenlik sanal alanı değildir. Ajanların araç izinlerini inceleyin. Ana projeye aktarım dosya listesi gösterildikten sonra ayrıca onay ister. Başlangıçtan sonra ana dalın ucu veya yerel dosyalar değişmişse aktarım durur.
- Görev metni, yanıt özetleri ve durum cihazda saklanır. Çalışma klasörleri ve sohbetler yeni görev açıldığında da korunur ve disk alanı kullanır. Paylaşılmaması gereken gizli bilgileri eklemeyin.

Çok sorulu kartlarda sol üstteki Geri düğmesi ilk sorudan sonra görünür. Sağdaki sayaçtan sorular arasında seçim yapabilirsiniz. Cevaplar aynı istek içinde korunur.
