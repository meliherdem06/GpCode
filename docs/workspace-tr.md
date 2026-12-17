# GpCode görev merkezi

Masaüstü çalışma alanında bir proje açıp sol menüden **Görev merkezi** seçeneğini kullan.

## Ajan ekibi

- **Paralel analiz** ile geliştirici ve test uzmanı birbirinden bağımsız görüş verir. **Tam ekip** modunda geliştirici ve tasarımcı da aynı Git kaydından ayrı klasörlerde çalışır. Aynı dosyaya yazarlarsa işlem durur. Devam edersen tasarımcı güncel değişiklikler üzerinde yeniden çalışır.
- **Ajan tartışması** iki görüş, itiraz ve ortak karar için dört istek kullanır. Paralel analiz de seçiliyse ilk iki istek ortaktır. Tam ekipte iki seçenek birlikte açıkken düzeltmeler hariç toplam on istek gerekir.
- **Limitte uyumlu hesaba geç** seçeneğiyle aynı modeli destekleyen, aynı devam grubundaki kullanılabilir bir hesap seçilebilir. Kota yenilenmesi sağlayıcı verisine bağlıdır. Bekleyen ekip görevini sürdürmek için proje açık olmalıdır. Uygulamayı çalışırken kapattıysan yeniden açtığında görev kaydını kontrol edip Devam et düğmesini kullan.
- Modeller görev metnini ve ekip raporlarını alır. **Proje hafızası** ekranında tercihlerini kaydet. Başarılı düzeltmeleri hatırlamayı açarsan son beş düzeltmenin özetleri yerel olarak tutulur. Hafıza açıkken yeni isteklere eklenir. Bir kaydı **Unut** ile silebilirsin.

## Bakım ve geçmiş

Saatlik tarama, proje açıkken çalışır. Büyük dosyaları, derleme klasörlerini ve taranan JavaScript veya TypeScript dosyalarında adı geçmeyen bağımlılıkları listeler. Bağımlılıkları kaldırmadan önce dinamik yüklemeleri ve yapılandırma dosyalarını kontrol et.

**Akıllı disk temizliği** projeye uygulanmış ekip görevlerinden yalnızca temiz Git çalışma klasörlerini kaldırabilir. Değişiklik, izlenmeyen veya Git tarafından yok sayılan dosya içeren klasörler korunur. Listeyi inceleyip onaylaman gerekir.

**Zaman makinesi** proje klasöründeki son 60 Git kaydını gösterir. Seçtiğin kaydın güncel sürümle dosya farklarını incele. Geri yükleme için temiz bir çalışma alanı gerekir. Onaydan sonra değişiklikler çalışma dosyalarına yazılır. Git dalı ve kayıt geçmişi korunur.

## Canlı önizleme

Yerel geliştirme sunucunu başlat. Örneğin `http://localhost:5173` adresini girip **Önizle** düğmesine bas. **Öğe seç** ile sayfada bir öğeye tıkla. İstediğin değişikliği yazıp modeli seç. **Ajana gönder** seçiciyi ve açıklamanı yeni bir sohbete aktarır. Dev sunucusu otomatik yenilemeyi desteklemiyorsa değişikliklerden sonra **Yenile** düğmesini kullan. Önizleme yalnızca aynı kaynaktan istek yükler. Farklı porttaki API'ler için yerel sunucu üzerinden vekil yönlendirme gerekebilir.

## Sohbet sekmeleri

Buradan proje rengini ve simgesini seçebilirsin. **Sohbet aç** menüsünden mevcut sohbetlerini seç. İkinci bir sekmede **Yan yana** ile iki konuşmayı birlikte aç. Başlığa tıklayarak tüm araçların ve onayların bulunduğu ana sohbete geçebilirsin. Sekmeyi kapatmak konuşmayı silmez.
