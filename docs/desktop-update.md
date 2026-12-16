# Masaüstü güncellemesi

Başlangıç noktası c4711ba. Geliştirme dalı feature/desktop-experience. Otomatik yayın yok.

## İzinler

[Claude Code](https://code.claude.com/docs/en/computer-use) ve [Codex](https://developers.openai.com/codex/app/computer-use/) sistem izinlerini uygulama paylaşımından ayrı tutuyor. GpCode yalnızca seçilen pencereyi paylaşır. Apple’ın [ekran kaydı](https://developer.apple.com/documentation/coregraphics/cgrequestscreencaptureaccess()) ve [erişilebilirlik](https://developer.apple.com/documentation/applicationservices/1459186-axisprocesstrustedwithoptions) izinlerini kullanıcı verir. [Electron](https://www.electronjs.org/docs/latest/api/system-preferences) üzerinden izin durumunu denetle. macOS yeniden başlatma isteyebilir.

İlk incelemede pencere listesinin platform değişkenini gölgelediği ve tarayıcı ayarlarının yalnızca üst projenin masaüstü köprüsünü tanıdığı görüldü.
